#pragma once
#include <array>
#include <atomic>
#include <cstdint>
#include "core/math/vec_quat.hpp"

namespace aeroforge {

struct ImuSample {
    uint64_t timestamp_us = 0;
    Vec3 accel_mps2{};
    Vec3 gyro_rps{};
    float temp_c = 25.0f;
};

struct BaroSample {
    uint64_t timestamp_us = 0;
    float altitude_m = 0.0f;
    float pressure_pa = 101325.0f;
};

struct GnssSample {
    uint64_t timestamp_us = 0;
    Vec3 pos_ned_m{};
    Vec3 vel_ned_mps{};
    uint8_t fix_type = 3;
    uint8_t satellites = 14;
};

struct AttitudeState {
    uint64_t timestamp_us = 0;
    Quat q{};
    EulerAngles euler{};
    Vec3 rate_rps{};
    Vec3 gyro_bias{};
    Vec3 pos_ned_m{};
    Vec3 vel_ned_mps{};
};

struct ControlSetpoint {
    Vec3 pos_ned_m{0.0f, 0.0f, -5.0f};
    float yaw_rad = 0.0f;
    bool armed = true;
};

struct ActuatorOutput {
    std::array<float, 8> channels{};
    uint8_t active_count = 4;
};

struct RcChannels {
    std::array<uint16_t, 16> ch{};
    uint8_t link_quality = 100;
    int8_t rssi_dbm = -55;
};

// Lock-free single-writer multi-reader double-buffered topic (uORB-inspired)
template <typename T>
class Topic {
public:
    void publish(const T& msg) {
        uint32_t next = 1u - active_.load(std::memory_order_relaxed);
        buf_[next] = msg;
        active_.store(next, std::memory_order_release);
        seq_.fetch_add(1, std::memory_order_release);
    }

    T latest() const {
        uint32_t idx = active_.load(std::memory_order_acquire);
        return buf_[idx];
    }

    uint32_t sequence() const { return seq_.load(std::memory_order_acquire); }

private:
    std::array<T, 2> buf_{};
    std::atomic<uint32_t> active_{0};
    std::atomic<uint32_t> seq_{0};
};

struct TopicBus {
    Topic<ImuSample> imu;
    Topic<BaroSample> baro;
    Topic<GnssSample> gnss;
    Topic<AttitudeState> state;
    Topic<ControlSetpoint> setpoint;
    Topic<ActuatorOutput> actuators;
    Topic<RcChannels> rc;
};

}  // namespace aeroforge
