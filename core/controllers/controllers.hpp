#pragma once
#include <algorithm>
#include <cmath>
#include <memory>
#include <string>
#include "core/bus/topic_bus.hpp"

namespace aeroforge {

struct ControlWrench {
    float thrust_norm = 0.0f;  // 0..1
    Vec3 torque{};             // roll, pitch, yaw normalized (-1..1)
};

class IController {
public:
    virtual ~IController() = default;
    virtual const char* name() const = 0;
    virtual void reset() = 0;
    virtual ControlWrench compute(const AttitudeState& st, const ControlSetpoint& sp, float dt) = 0;
};

// 1. Standard PX4/ArduPilot-style Cascaded PID (Pos -> Vel -> Att -> Rate)
class CascadedPIDController : public IController {
public:
    const char* name() const override { return "cascaded_pid"; }
    void reset() override {
        vel_z_int_ = 0.0f;
        rate_int_ = {};
        prev_rate_ = {};
    }

    ControlWrench compute(const AttitudeState& st, const ControlSetpoint& sp, float dt) override {
        if (!sp.armed) return {};
        dt = std::max(dt, 1e-4f);

        // Outer Position P -> Desired Velocity
        Vec3 pos_err = sp.pos_ned_m - st.pos_ned_m;
        Vec3 vel_sp{
            clampf(pos_err.x * 1.1f, -5.0f, 5.0f),
            clampf(pos_err.y * 1.1f, -5.0f, 5.0f),
            clampf(pos_err.z * 1.4f, -3.0f, 3.0f)
        };

        // Velocity PID -> Desired Acceleration
        Vec3 vel_err = vel_sp - st.vel_ned_mps;
        vel_z_int_ = clampf(vel_z_int_ + vel_err.z * dt * 0.45f, -0.25f, 0.25f);
        float acc_x = clampf(vel_err.x * 1.8f, -5.0f, 5.0f);
        float acc_y = clampf(vel_err.y * 1.8f, -5.0f, 5.0f);
        float thrust_cmd = clampf(0.50f - (vel_err.z * 0.22f + vel_z_int_), 0.05f, 0.95f);

        // Desired Tilt Angles (NED: +pitch tilts nose up -> -x accel; +roll -> +y accel)
        float cy = std::cos(st.euler.yaw), sy = std::sin(st.euler.yaw);
        float acc_fwd = cy * acc_x + sy * acc_y;
        float acc_right = -sy * acc_x + cy * acc_y;
        float pitch_sp = clampf(-acc_fwd / kGravity, -0.45f, 0.45f);
        float roll_sp = clampf(acc_right / kGravity, -0.45f, 0.45f);

        // Attitude P -> Desired Body Rates
        float yaw_err = std::atan2(std::sin(sp.yaw_rad - st.euler.yaw), std::cos(sp.yaw_rad - st.euler.yaw));
        Vec3 rate_sp{
            (roll_sp - st.euler.roll) * 5.2f,
            (pitch_sp - st.euler.pitch) * 5.2f,
            yaw_err * 2.8f
        };

        // Inner Rate PID
        Vec3 rate_err = rate_sp - st.rate_rps;
        rate_int_.x = clampf(rate_int_.x + rate_err.x * dt * 0.15f, -0.2f, 0.2f);
        rate_int_.y = clampf(rate_int_.y + rate_err.y * dt * 0.15f, -0.2f, 0.2f);
        rate_int_.z = clampf(rate_int_.z + rate_err.z * dt * 0.10f, -0.2f, 0.2f);
        Vec3 rate_d = (st.rate_rps - prev_rate_) * (1.0f / dt);
        prev_rate_ = st.rate_rps;

        ControlWrench w;
        w.thrust_norm = thrust_cmd;
        w.torque.x = clampf(rate_err.x * 0.22f + rate_int_.x - rate_d.x * 0.008f, -0.4f, 0.4f);
        w.torque.y = clampf(rate_err.y * 0.22f + rate_int_.y - rate_d.y * 0.008f, -0.4f, 0.4f);
        w.torque.z = clampf(rate_err.z * 0.18f + rate_int_.z - rate_d.z * 0.004f, -0.3f, 0.3f);
        return w;
    }

private:
    float vel_z_int_ = 0.0f;
    Vec3 rate_int_{};
    Vec3 prev_rate_{};
};

// 2. INDI (Incremental Nonlinear Dynamic Inversion) Controller for disturbance rejection
class INDIController : public IController {
public:
    const char* name() const override { return "indi"; }
    void reset() override { prev_rate_ = {}; prev_torque_ = {}; vel_z_int_ = 0.0f; }

    ControlWrench compute(const AttitudeState& st, const ControlSetpoint& sp, float dt) override {
        if (!sp.armed) return {};
        dt = std::max(dt, 1e-4f);

        Vec3 pos_err = sp.pos_ned_m - st.pos_ned_m;
        Vec3 vel_sp{
            clampf(pos_err.x * 1.25f, -6.0f, 6.0f),
            clampf(pos_err.y * 1.25f, -6.0f, 6.0f),
            clampf(pos_err.z * 1.50f, -3.5f, 3.5f)
        };
        Vec3 vel_err = vel_sp - st.vel_ned_mps;
        vel_z_int_ = clampf(vel_z_int_ + vel_err.z * dt * 0.5f, -0.25f, 0.25f);
        float thrust_cmd = clampf(0.50f - (vel_err.z * 0.24f + vel_z_int_), 0.05f, 0.95f);

        float cy = std::cos(st.euler.yaw), sy = std::sin(st.euler.yaw);
        float acc_fwd = cy * clampf(vel_err.x * 2.0f, -6.0f, 6.0f) + sy * clampf(vel_err.y * 2.0f, -6.0f, 6.0f);
        float acc_right = -sy * clampf(vel_err.x * 2.0f, -6.0f, 6.0f) + cy * clampf(vel_err.y * 2.0f, -6.0f, 6.0f);
        float pitch_sp = clampf(-acc_fwd / kGravity, -0.50f, 0.50f);
        float roll_sp = clampf(acc_right / kGravity, -0.50f, 0.50f);
        float yaw_err = std::atan2(std::sin(sp.yaw_rad - st.euler.yaw), std::cos(sp.yaw_rad - st.euler.yaw));

        Vec3 rate_sp{
            (roll_sp - st.euler.roll) * 6.0f,
            (pitch_sp - st.euler.pitch) * 6.0f,
            yaw_err * 3.2f
        };
        Vec3 ang_acc_meas = (st.rate_rps - prev_rate_) * (1.0f / dt);
        prev_rate_ = st.rate_rps;

        Vec3 ang_acc_des = (rate_sp - st.rate_rps) * 9.5f;
        Vec3 d_torque = (ang_acc_des - ang_acc_meas) * 0.014f;
        prev_torque_.x = clampf(prev_torque_.x * 0.92f + d_torque.x, -0.45f, 0.45f);
        prev_torque_.y = clampf(prev_torque_.y * 0.92f + d_torque.y, -0.45f, 0.45f);
        prev_torque_.z = clampf(prev_torque_.z * 0.92f + d_torque.z * 0.7f, -0.35f, 0.35f);

        return {thrust_cmd, prev_torque_};
    }

private:
    float vel_z_int_ = 0.0f;
    Vec3 prev_rate_{};
    Vec3 prev_torque_{};
};

class IMixer {
public:
    virtual ~IMixer() = default;
    virtual const char* name() const = 0;
    virtual ActuatorOutput mix(const ControlWrench& w) const = 0;
};

class QuadXMixer : public IMixer {
public:
    const char* name() const override { return "quad_x"; }
    ActuatorOutput mix(const ControlWrench& w) const override {
        ActuatorOutput out;
        out.active_count = 4;
        // M0: Front-Right (CCW), M1: Rear-Left (CCW), M2: Front-Left (CW), M3: Rear-Right (CW)
        out.channels[0] = clampf(w.thrust_norm - w.torque.x + w.torque.y + w.torque.z, 0.0f, 1.0f);
        out.channels[1] = clampf(w.thrust_norm + w.torque.x - w.torque.y + w.torque.z, 0.0f, 1.0f);
        out.channels[2] = clampf(w.thrust_norm + w.torque.x + w.torque.y - w.torque.z, 0.0f, 1.0f);
        out.channels[3] = clampf(w.thrust_norm - w.torque.x - w.torque.y - w.torque.z, 0.0f, 1.0f);
        return out;
    }
};

class HexXMixer : public IMixer {
public:
    const char* name() const override { return "hex_x"; }
    ActuatorOutput mix(const ControlWrench& w) const override {
        ActuatorOutput out;
        out.active_count = 6;
        constexpr float s60 = 0.8660254f;
        out.channels[0] = clampf(w.thrust_norm - w.torque.x + 0.0f * w.torque.y + w.torque.z, 0.0f, 1.0f);
        out.channels[1] = clampf(w.thrust_norm + w.torque.x + 0.0f * w.torque.y - w.torque.z, 0.0f, 1.0f);
        out.channels[2] = clampf(w.thrust_norm + 0.5f * w.torque.x + s60 * w.torque.y + w.torque.z, 0.0f, 1.0f);
        out.channels[3] = clampf(w.thrust_norm - 0.5f * w.torque.x - s60 * w.torque.y - w.torque.z, 0.0f, 1.0f);
        out.channels[4] = clampf(w.thrust_norm - 0.5f * w.torque.x + s60 * w.torque.y - w.torque.z, 0.0f, 1.0f);
        out.channels[5] = clampf(w.thrust_norm + 0.5f * w.torque.x - s60 * w.torque.y + w.torque.z, 0.0f, 1.0f);
        return out;
    }
};

class FixedWingMixer : public IMixer {
public:
    const char* name() const override { return "fixed_wing"; }
    ActuatorOutput mix(const ControlWrench& w) const override {
        ActuatorOutput out;
        out.active_count = 4;
        out.channels[0] = clampf(w.thrust_norm, 0.0f, 1.0f);              // Pusher throttle
        out.channels[1] = clampf(0.5f + w.torque.x * 0.8f, 0.0f, 1.0f);   // Aileron
        out.channels[2] = clampf(0.5f + w.torque.y * 0.8f, 0.0f, 1.0f);   // Elevator
        out.channels[3] = clampf(0.5f + w.torque.z * 0.8f, 0.0f, 1.0f);   // Rudder
        return out;
    }
};

class VTOLMixer : public IMixer {
public:
    const char* name() const override { return "vtol"; }
    ActuatorOutput mix(const ControlWrench& w) const override {
        ActuatorOutput out = QuadXMixer{}.mix(w);
        out.active_count = 6;
        out.channels[4] = clampf(w.thrust_norm * 0.35f, 0.0f, 1.0f);      // Forward cruise motor
        out.channels[5] = clampf(0.5f + w.torque.y * 0.5f, 0.0f, 1.0f);   // Elevon trim
        return out;
    }
};

inline std::unique_ptr<IController> make_controller(const std::string& type) {
    if (type == "indi") return std::make_unique<INDIController>();
    return std::make_unique<CascadedPIDController>();
}

inline std::unique_ptr<IMixer> make_mixer(const std::string& airframe) {
    if (airframe == "hex_x") return std::make_unique<HexXMixer>();
    if (airframe == "fixed_wing") return std::make_unique<FixedWingMixer>();
    if (airframe == "vtol") return std::make_unique<VTOLMixer>();
    return std::make_unique<QuadXMixer>();
}

}  // namespace aeroforge
