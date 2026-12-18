#pragma once
#include <arpa/inet.h>
#include <cstdint>
#include <cstring>
#include <deque>
#include <fcntl.h>
#include <netinet/in.h>
#include <string>
#include <sys/socket.h>
#include <termios.h>
#include <unistd.h>
#include <vector>
#include "core/hal/hal_interfaces.hpp"

namespace aeroforge::comms {

// ============================================================================
// 1. CRC Algorithms (MAVLink X.25/MCRF4XX, CRSF CRC-8/DVB-S2, Debug CRC-32)
// ============================================================================
inline uint16_t crc16_mcrf4xx(const uint8_t* data, size_t len, uint8_t crc_extra) {
    uint16_t crc = 0xFFFF;
    auto acc = [&](uint8_t b) {
        uint8_t tmp = b ^ static_cast<uint8_t>(crc & 0xFF);
        tmp ^= static_cast<uint8_t>(tmp << 4);
        crc = (crc >> 8) ^ (static_cast<uint16_t>(tmp) << 8) ^ (static_cast<uint16_t>(tmp) << 3) ^ (tmp >> 4);
    };
    for (size_t i = 0; i < len; ++i) acc(data[i]);
    acc(crc_extra);
    return crc;
}

inline uint8_t crc8_dvb_s2(const uint8_t* data, size_t len) {
    uint8_t crc = 0;
    for (size_t i = 0; i < len; ++i) {
        crc ^= data[i];
        for (int b = 0; b < 8; ++b) {
            crc = (crc & 0x80) ? static_cast<uint8_t>((crc << 1) ^ 0xD5) : static_cast<uint8_t>(crc << 1);
        }
    }
    return crc;
}

inline uint32_t crc32_ieee(const uint8_t* data, size_t len) {
    uint32_t crc = 0xFFFFFFFFu;
    for (size_t i = 0; i < len; ++i) {
        crc ^= data[i];
        for (int b = 0; b < 8; ++b) {
            crc = (crc & 1u) ? ((crc >> 1) ^ 0xEDB88320u) : (crc >> 1);
        }
    }
    return ~crc;
}

// ============================================================================
// 2. MAVLink v2 Codec (0xFD framing + CRC16)
// ============================================================================
struct MavlinkFrame {
    uint8_t seq = 0;
    uint8_t sysid = 1;
    uint8_t compid = 1;
    uint32_t msgid = 0;
    std::vector<uint8_t> payload;
};

class MavlinkV2Codec {
public:
    static std::vector<uint8_t> encode(const MavlinkFrame& f, uint8_t crc_extra) {
        std::vector<uint8_t> out;
        out.reserve(12 + f.payload.size());
        out.push_back(0xFD);  // MAVLink v2 STX
        out.push_back(static_cast<uint8_t>(f.payload.size()));
        out.push_back(0x00);  // incompat_flags
        out.push_back(0x00);  // compat_flags
        out.push_back(f.seq);
        out.push_back(f.sysid);
        out.push_back(f.compid);
        out.push_back(static_cast<uint8_t>(f.msgid & 0xFF));
        out.push_back(static_cast<uint8_t>((f.msgid >> 8) & 0xFF));
        out.push_back(static_cast<uint8_t>((f.msgid >> 16) & 0xFF));
        out.insert(out.end(), f.payload.begin(), f.payload.end());
        uint16_t crc = crc16_mcrf4xx(out.data() + 1, out.size() - 1, crc_extra);
        out.push_back(static_cast<uint8_t>(crc & 0xFF));
        out.push_back(static_cast<uint8_t>((crc >> 8) & 0xFF));
        return out;
    }

    static bool decode(const std::vector<uint8_t>& raw, uint8_t crc_extra, MavlinkFrame& out) {
        if (raw.size() < 12 || raw[0] != 0xFD) return false;
        uint8_t plen = raw[1];
        if (raw.size() != static_cast<size_t>(12 + plen)) return false;
        uint16_t expected = crc16_mcrf4xx(raw.data() + 1, 9 + plen, crc_extra);
        uint16_t got = static_cast<uint16_t>(raw[10 + plen]) | (static_cast<uint16_t>(raw[11 + plen]) << 8);
        if (expected != got) return false;
        out.seq = raw[4];
        out.sysid = raw[5];
        out.compid = raw[6];
        out.msgid = raw[7] | (static_cast<uint32_t>(raw[8]) << 8) | (static_cast<uint32_t>(raw[9]) << 16);
        out.payload.assign(raw.begin() + 10, raw.begin() + 10 + plen);
        return true;
    }
};

// ============================================================================
// 3. ExpressLRS CRSF 16-Channel Frame Codec (0xC8 + CRC8/DVB-S2)
// ============================================================================
class CrsfCodec {
public:
    static std::vector<uint8_t> encode_rc(const std::array<uint16_t, 16>& ch) {
        std::vector<uint8_t> pkt(26, 0);
        pkt[0] = 0xC8;  // Flight controller sync byte
        pkt[1] = 24;    // Type + 22 bytes payload + CRC
        pkt[2] = 0x16;  // RC_CHANNELS_PACKED
        uint32_t bitbuf = 0;
        int bits = 0;
        size_t idx = 3;
        for (int i = 0; i < 16; ++i) {
            uint32_t v = ch[i] & 0x7FFu;
            bitbuf |= (v << bits);
            bits += 11;
            while (bits >= 8) {
                pkt[idx++] = static_cast<uint8_t>(bitbuf & 0xFFu);
                bitbuf >>= 8;
                bits -= 8;
            }
        }
        pkt[25] = crc8_dvb_s2(pkt.data() + 2, 23);
        return pkt;
    }

    static bool decode_rc(const std::vector<uint8_t>& pkt, std::array<uint16_t, 16>& ch) {
        if (pkt.size() != 26 || pkt[0] != 0xC8 || pkt[2] != 0x16) return false;
        if (crc8_dvb_s2(pkt.data() + 2, 23) != pkt[25]) return false;
        uint32_t bitbuf = 0;
        int bits = 0;
        size_t idx = 3;
        for (int i = 0; i < 16; ++i) {
            while (bits < 11) {
                bitbuf |= (static_cast<uint32_t>(pkt[idx++]) << bits);
                bits += 8;
            }
            ch[i] = static_cast<uint16_t>(bitbuf & 0x7FFu);
            bitbuf >>= 11;
            bits -= 11;
        }
        return true;
    }
};

// ============================================================================
// 4. COBS + CRC-32 High-Speed Binary Telemetry Frame
// ============================================================================
class CobsDebugCodec {
public:
    static std::vector<uint8_t> encode(const std::vector<uint8_t>& payload) {
        std::vector<uint8_t> raw = payload;
        uint32_t crc = crc32_ieee(raw.data(), raw.size());
        for (int i = 0; i < 4; ++i) raw.push_back(static_cast<uint8_t>((crc >> (8 * i)) & 0xFFu));

        std::vector<uint8_t> out;
        out.push_back(0);
        size_t code_idx = 0;
        uint8_t code = 1;
        for (uint8_t b : raw) {
            if (b == 0) {
                out[code_idx] = code;
                code_idx = out.size();
                out.push_back(0);
                code = 1;
            } else {
                out.push_back(b);
                if (++code == 0xFF) {
                    out[code_idx] = code;
                    code_idx = out.size();
                    out.push_back(0);
                    code = 1;
                }
            }
        }
        out[code_idx] = code;
        out.push_back(0x00);  // Delimiter
        return out;
    }

    static bool decode(const std::vector<uint8_t>& frame, std::vector<uint8_t>& payload) {
        if (frame.size() < 6 || frame.back() != 0x00) return false;
        std::vector<uint8_t> raw;
        size_t i = 0;
        while (i + 1 < frame.size()) {
            uint8_t code = frame[i++];
            if (code == 0) return false;
            for (uint8_t c = 1; c < code; ++c) {
                if (i + 1 >= frame.size()) return false;
                raw.push_back(frame[i++]);
            }
            if (code < 0xFF && i + 1 < frame.size()) raw.push_back(0x00);
        }
        if (raw.size() < 4) return false;
        size_t plen = raw.size() - 4;
        uint32_t expected = crc32_ieee(raw.data(), plen);
        uint32_t got = 0;
        for (int k = 0; k < 4; ++k) got |= (static_cast<uint32_t>(raw[plen + k]) << (8 * k));
        if (expected != got) return false;
        payload.assign(raw.begin(), raw.begin() + plen);
        return true;
    }
};

// ============================================================================
// 5. Real Transports: POSIX Serial/USB-CDC, UDP Socket & Loopback
// ============================================================================
class LoopbackTransport : public ITransport {
public:
    explicit LoopbackTransport(std::string id) : id_(std::move(id)) {}
    const char* name() const override { return id_.c_str(); }
    bool open() override { open_ = true; return true; }
    void close() override { open_ = false; q_.clear(); }
    bool is_open() const override { return open_; }
    void set_fault_drop(bool drop) { drop_all_ = drop; }

    int write_bytes(const uint8_t* data, size_t len) override {
        if (!open_ || drop_all_) return -1;
        for (size_t i = 0; i < len; ++i) q_.push_back(data[i]);
        return static_cast<int>(len);
    }

    int read_bytes(uint8_t* buf, size_t max_len) override {
        if (!open_) return -1;
        size_t n = std::min(max_len, q_.size());
        for (size_t i = 0; i < n; ++i) {
            buf[i] = q_.front();
            q_.pop_front();
        }
        return static_cast<int>(n);
    }

private:
    std::string id_;
    bool open_ = false;
    bool drop_all_ = false;
    std::deque<uint8_t> q_;
};

class SerialTransport : public ITransport {
public:
    SerialTransport(std::string dev, uint32_t baud) : dev_(std::move(dev)), baud_(baud) {}
    ~SerialTransport() override { close(); }
    const char* name() const override { return dev_.c_str(); }

    bool open() override {
        fd_ = ::open(dev_.c_str(), O_RDWR | O_NOCTTY | O_NONBLOCK);
        if (fd_ < 0) return false;
        struct termios tty{};
        if (tcgetattr(fd_, &tty) != 0) { close(); return false; }
        speed_t spd = B115200;
        if (baud_ >= 921600) spd = B921600;
        else if (baud_ >= 460800) spd = B460800;
        else if (baud_ >= 230400) spd = B230400;
        cfsetispeed(&tty, spd);
        cfsetospeed(&tty, spd);
        cfmakeraw(&tty);
        tty.c_cflag |= (CLOCAL | CREAD);
        tty.c_cc[VMIN] = 0;
        tty.c_cc[VTIME] = 0;
        if (tcsetattr(fd_, TCSANOW, &tty) != 0) { close(); return false; }
        return true;
    }

    void close() override {
        if (fd_ >= 0) { ::close(fd_); fd_ = -1; }
    }
    bool is_open() const override { return fd_ >= 0; }
    int write_bytes(const uint8_t* data, size_t len) override {
        return (fd_ >= 0) ? static_cast<int>(::write(fd_, data, len)) : -1;
    }
    int read_bytes(uint8_t* buf, size_t max_len) override {
        return (fd_ >= 0) ? static_cast<int>(::read(fd_, buf, max_len)) : -1;
    }

private:
    std::string dev_;
    uint32_t baud_;
    int fd_ = -1;
};

class UdpTransport : public ITransport {
public:
    UdpTransport(std::string remote_ip, uint16_t remote_port, uint16_t local_port = 0)
        : ip_(std::move(remote_ip)), rport_(remote_port), lport_(local_port) {}
    ~UdpTransport() override { close(); }
    const char* name() const override { return ip_.c_str(); }

    bool open() override {
        fd_ = ::socket(AF_INET, SOCK_DGRAM, 0);
        if (fd_ < 0) return false;
        int flags = fcntl(fd_, F_GETFL, 0);
        fcntl(fd_, F_SETFL, flags | O_NONBLOCK);
        if (lport_ > 0) {
            sockaddr_in local{};
            local.sin_family = AF_INET;
            local.sin_addr.s_addr = INADDR_ANY;
            local.sin_port = htons(lport_);
            if (::bind(fd_, reinterpret_cast<sockaddr*>(&local), sizeof(local)) < 0) {
                close(); return false;
            }
        }
        remote_.sin_family = AF_INET;
        remote_.sin_port = htons(rport_);
        ::inet_pton(AF_INET, ip_.c_str(), &remote_.sin_addr);
        return true;
    }

    void close() override { if (fd_ >= 0) { ::close(fd_); fd_ = -1; } }
    bool is_open() const override { return fd_ >= 0; }

    int write_bytes(const uint8_t* data, size_t len) override {
        if (fd_ < 0) return -1;
        return static_cast<int>(::sendto(fd_, data, len, 0, reinterpret_cast<sockaddr*>(&remote_), sizeof(remote_)));
    }

    int read_bytes(uint8_t* buf, size_t max_len) override {
        if (fd_ < 0) return -1;
        return static_cast<int>(::recvfrom(fd_, buf, max_len, 0, nullptr, nullptr));
    }

private:
    std::string ip_;
    uint16_t rport_, lport_;
    int fd_ = -1;
    sockaddr_in remote_{};
};

// ============================================================================
// 6. Strengthened Multi-Link Router with Automatic Primary->Backup Failover
// ============================================================================
struct LinkMetrics {
    std::string name;
    uint32_t tx_packets = 0;
    uint32_t tx_errors = 0;
    uint32_t rx_packets = 0;
    bool healthy = true;
};

class CommRouter {
public:
    void add_link(ITransport* link, bool is_primary) {
        if (is_primary) {
            primary_ = link;
            primary_stats_.name = link->name();
        } else {
            backup_ = link;
            backup_stats_.name = link->name();
        }
    }

    bool send_reliable(const std::vector<uint8_t>& frame) {
        ITransport* active = using_backup_ ? backup_ : primary_;
        LinkMetrics& stats = using_backup_ ? backup_stats_ : primary_stats_;
        if (active && active->is_open()) {
            int n = active->write_bytes(frame.data(), frame.size());
            if (n == static_cast<int>(frame.size())) {
                stats.tx_packets++;
                stats.healthy = true;
                consecutive_failures_ = 0;
                return true;
            }
            stats.tx_errors++;
            consecutive_failures_++;
        } else {
            consecutive_failures_++;
        }

        // Automatic failover if primary fails >= 2 consecutive sends
        if (!using_backup_ && consecutive_failures_ >= 2 && backup_ && backup_->is_open()) {
            using_backup_ = true;
            primary_stats_.healthy = false;
            failover_count_++;
            int n = backup_->write_bytes(frame.data(), frame.size());
            if (n == static_cast<int>(frame.size())) {
                backup_stats_.tx_packets++;
                return true;
            }
        }
        return false;
    }

    bool is_using_backup() const { return using_backup_; }
    uint32_t failover_count() const { return failover_count_; }
    const LinkMetrics& primary_metrics() const { return primary_stats_; }
    const LinkMetrics& backup_metrics() const { return backup_stats_; }

private:
    ITransport* primary_ = nullptr;
    ITransport* backup_ = nullptr;
    LinkMetrics primary_stats_{};
    LinkMetrics backup_stats_{};
    bool using_backup_ = false;
    uint32_t consecutive_failures_ = 0;
    uint32_t failover_count_ = 0;
};

}  // namespace aeroforge::comms
