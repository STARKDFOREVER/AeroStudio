#pragma once
#include <cstddef>
#include <cstdint>
#include <string>
#include "core/bus/topic_bus.hpp"

namespace aeroforge {

enum class BoardTarget {
    SITL_HOST,
    STM32H743,
    STM32H753,
    RP2350,
    ESP32_S3
};

struct BoardCapabilities {
    const char* name;
    uint32_t cpu_mhz;
    uint32_t ram_kb;
    uint32_t max_rate_hz;
    bool has_fdcan;
    bool has_usb_cdc;
    bool has_double_fpu;
};

inline BoardCapabilities get_board_caps(BoardTarget t) {
    switch (t) {
        case BoardTarget::STM32H743: return {"STM32H743 (Cortex-M7)", 480, 1024, 4000, true, true, true};
        case BoardTarget::STM32H753: return {"STM32H753 (FMUv6X)", 480, 1024, 4000, true, true, true};
        case BoardTarget::RP2350:    return {"RP2350 (Dual Cortex-M33)", 150, 520, 2000, false, true, false};
        case BoardTarget::ESP32_S3:  return {"ESP32-S3 (Xtensa LX7)", 240, 512, 1000, false, true, false};
        default:                     return {"Host SITL (x86_64/ARM64)", 3000, 16384, 8000, true, true, true};
    }
}

class IClock {
public:
    virtual ~IClock() = default;
    virtual uint64_t micros() const = 0;
};

class ITransport {
public:
    virtual ~ITransport() = default;
    virtual const char* name() const = 0;
    virtual bool open() = 0;
    virtual void close() = 0;
    virtual bool is_open() const = 0;
    virtual int write_bytes(const uint8_t* data, size_t len) = 0;
    virtual int read_bytes(uint8_t* buf, size_t max_len) = 0;
};

class IActuator {
public:
    virtual ~IActuator() = default;
    virtual void write_outputs(const ActuatorOutput& out) = 0;
};

}  // namespace aeroforge
