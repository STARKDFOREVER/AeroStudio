#pragma once
#include <cstdint>
#include <string>
#include <vector>
#include "core/math/vec_quat.hpp"

namespace aeroforge::safety {

enum class FlightMode : uint8_t {
    ACRO = 0,
    STABILIZED,
    ALT_HOLD,
    POS_HOLD,
    AUTO_MISSION,
    OFFBOARD,
    FAILSAFE_RTL,
    FAILSAFE_LAND
};

enum class ArmState : uint8_t {
    DISARMED = 0,
    ARMED,
    EMERGENCY_KILL
};

struct PreArmHealth {
    bool imu_calibrated = true;
    float dual_imu_diff_rps = 0.02f;
    bool baro_healthy = true;
    bool mag_calibrated = true;
    uint8_t gnss_fix = 3;
    float gnss_hdop = 0.9f;
    float battery_v = 22.8f;      // 6S nominal
    float battery_min_v = 21.0f;
    uint8_t rc_link_quality = 98;
    bool safety_switch_off = true;
};

struct GeofenceConfig {
    bool enabled = true;
    float max_radius_m = 120.0f;
    float max_alt_m = 60.0f;
};

struct PreArmReport {
    bool passed = true;
    std::vector<std::string> failures;
};

class Commander {
public:
    PreArmReport run_prearm_checks(const PreArmHealth& h, FlightMode mode) const {
        PreArmReport r;
        if (!h.imu_calibrated) r.failures.push_back("PREARM: IMU not calibrated");
        if (h.dual_imu_diff_rps > 0.25f) r.failures.push_back("PREARM: Dual-IMU discrepancy exceeded");
        if (!h.baro_healthy) r.failures.push_back("PREARM: Barometer unhealthy");
        if (!h.mag_calibrated) r.failures.push_back("PREARM: Compass not calibrated");
        if (h.battery_v < h.battery_min_v) r.failures.push_back("PREARM: Battery voltage below failsafe threshold");
        if (h.rc_link_quality < 50) r.failures.push_back("PREARM: RC link quality < 50%");
        if (!h.safety_switch_off) r.failures.push_back("PREARM: Hardware safety switch active");
        bool needs_gnss = (mode == FlightMode::POS_HOLD || mode == FlightMode::AUTO_MISSION || mode == FlightMode::FAILSAFE_RTL);
        if (needs_gnss && (h.gnss_fix < 3 || h.gnss_hdop > 2.2f)) {
            r.failures.push_back("PREARM: 3D GNSS fix with HDOP <= 2.2 required for autonomous mode");
        }
        r.passed = r.failures.empty();
        return r;
    }

    bool try_arm(const PreArmHealth& h, std::string& reason_out) {
        auto rep = run_prearm_checks(h, mode_);
        if (!rep.passed) {
            reason_out = rep.failures.front();
            return false;
        }
        arm_state_ = ArmState::ARMED;
        reason_out = "ARMED OK";
        return true;
    }

    void disarm() { arm_state_ = ArmState::DISARMED; }
    void emergency_kill() { arm_state_ = ArmState::EMERGENCY_KILL; }
    void set_mode(FlightMode m) { mode_ = m; }

    // Continuous in-flight failsafe & geofence monitor
    bool evaluate_failsafe(const PreArmHealth& h, const Vec3& pos_ned, const GeofenceConfig& fence, std::string& alert) {
        if (arm_state_ != ArmState::ARMED) return false;
        if (h.battery_v < h.battery_min_v - 0.8f) {
            mode_ = FlightMode::FAILSAFE_LAND;
            alert = "CRITICAL_BATTERY -> FAILSAFE_LAND";
            return true;
        }
        if (h.rc_link_quality < 15) {
            mode_ = FlightMode::FAILSAFE_RTL;
            alert = "RC_LOSS -> FAILSAFE_RTL";
            return true;
        }
        if (fence.enabled) {
            float r = std::hypot(pos_ned.x, pos_ned.y);
            float alt = -pos_ned.z;
            if (r > fence.max_radius_m || alt > fence.max_alt_m) {
                mode_ = FlightMode::FAILSAFE_RTL;
                alert = "GEOFENCE_BREACH -> FAILSAFE_RTL";
                return true;
            }
        }
        return false;
    }

    ArmState arm_state() const { return arm_state_; }
    FlightMode mode() const { return mode_; }

private:
    ArmState arm_state_ = ArmState::DISARMED;
    FlightMode mode_ = FlightMode::POS_HOLD;
};

}  // namespace aeroforge::safety
