#pragma once
#include <array>
#include <cmath>
#include <random>
#include "core/bus/topic_bus.hpp"

namespace aeroforge::sim {

struct SimConfig {
    float mass_kg = 1.45f;
    float max_total_thrust_n = 28.5f;  // ~2:1 TWR
    float arm_len_m = 0.225f;
    Vec3 inertia{0.022f, 0.022f, 0.040f};
    float motor_tau_s = 0.020f;
    float gyro_noise_std = 0.008f;
    float accel_noise_std = 0.08f;
    Vec3 gyro_bias_true{0.015f, -0.012f, 0.008f};
    Vec3 wind_ned_mps{0.0f, 0.0f, 0.0f};
    int fault_motor_idx = -1;
    float fault_scale = 1.0f;
};

struct TrueVehicleState {
    uint64_t time_us = 0;
    Vec3 pos_ned_m{};
    Vec3 vel_ned_mps{};
    Quat q{};
    Vec3 omega_body{};
    std::array<float, 8> motor_actual{};
};

class RigidBody6DoF {
public:
    explicit RigidBody6DoF(SimConfig cfg = {}) : cfg_(cfg), rng_(42), norm_(0.0f, 1.0f) {}

    void reset() { st_ = TrueVehicleState{}; }

    void step(const ActuatorOutput& cmd, float dt) {
        // First-order motor lag + optional fault injection
        for (uint8_t i = 0; i < cmd.active_count; ++i) {
            float target = clampf(cmd.channels[i], 0.0f, 1.0f);
            if (static_cast<int>(i) == cfg_.fault_motor_idx) target *= cfg_.fault_scale;
            float alpha = dt / (cfg_.motor_tau_s + dt);
            st_.motor_actual[i] += alpha * (target - st_.motor_actual[i]);
        }

        // Compute net thrust and body torque (Quad-X / Hex-X generalized)
        float thrust_sum = 0.0f;
        Vec3 tau{};
        if (cmd.active_count >= 4) {
            float m0 = st_.motor_actual[0];
            float m1 = st_.motor_actual[1];
            float m2 = st_.motor_actual[2];
            float m3 = st_.motor_actual[3];
            float per_motor = cfg_.max_total_thrust_n / static_cast<float>(cmd.active_count);
            for (uint8_t i = 0; i < cmd.active_count; ++i) thrust_sum += st_.motor_actual[i] * per_motor;
            float k_arm = cfg_.arm_len_m * per_motor * 0.7071f;
            tau.x = (-m0 + m1 + m2 - m3) * k_arm;
            tau.y = ( m0 - m1 + m2 - m3) * k_arm;
            tau.z = ( m0 + m1 - m2 - m3) * (per_motor * 0.05f);
        }

        // Rotational dynamics: I * w_dot = tau - w x (I * w) - damping
        Vec3 Iw{cfg_.inertia.x * st_.omega_body.x, cfg_.inertia.y * st_.omega_body.y, cfg_.inertia.z * st_.omega_body.z};
        Vec3 gyroscopic = st_.omega_body.cross(Iw);
        Vec3 alpha_body{
            (tau.x - gyroscopic.x - 0.01f * st_.omega_body.x) / cfg_.inertia.x,
            (tau.y - gyroscopic.y - 0.01f * st_.omega_body.y) / cfg_.inertia.y,
            (tau.z - gyroscopic.z - 0.015f * st_.omega_body.z) / cfg_.inertia.z
        };
        st_.omega_body += alpha_body * dt;
        st_.q.integrate_gyro(st_.omega_body, dt);

        // Translational dynamics in NED (thrust points along -Z in body frame)
        Vec3 f_thrust_ned = st_.q.rotate({0.0f, 0.0f, -thrust_sum});
        Vec3 v_rel = st_.vel_ned_mps - cfg_.wind_ned_mps;
        Vec3 f_drag = v_rel * (-0.28f);
        Vec3 acc_ned = (f_thrust_ned + f_drag) * (1.0f / cfg_.mass_kg) + Vec3{0.0f, 0.0f, kGravity};
        last_specific_force_body_ = st_.q.conjugate().rotate(acc_ned - Vec3{0.0f, 0.0f, kGravity});

        st_.vel_ned_mps += acc_ned * dt;
        st_.pos_ned_m += st_.vel_ned_mps * dt;

        // Ground contact constraint (z <= 0 in NED)
        if (st_.pos_ned_m.z > 0.0f) {
            st_.pos_ned_m.z = 0.0f;
            if (st_.vel_ned_mps.z > 0.0f) st_.vel_ned_mps.z = 0.0f;
        }
        st_.time_us += static_cast<uint64_t>(dt * 1e6f);
    }

    ImuSample sample_imu() {
        ImuSample s;
        s.timestamp_us = st_.time_us;
        s.gyro_rps = {
            st_.omega_body.x + cfg_.gyro_bias_true.x + norm_(rng_) * cfg_.gyro_noise_std,
            st_.omega_body.y + cfg_.gyro_bias_true.y + norm_(rng_) * cfg_.gyro_noise_std,
            st_.omega_body.z + cfg_.gyro_bias_true.z + norm_(rng_) * cfg_.gyro_noise_std
        };
        s.accel_mps2 = {
            last_specific_force_body_.x + norm_(rng_) * cfg_.accel_noise_std,
            last_specific_force_body_.y + norm_(rng_) * cfg_.accel_noise_std,
            last_specific_force_body_.z + norm_(rng_) * cfg_.accel_noise_std
        };
        return s;
    }

    BaroSample sample_baro() {
        BaroSample b;
        b.timestamp_us = st_.time_us;
        b.altitude_m = -st_.pos_ned_m.z + norm_(rng_) * 0.06f;
        return b;
    }

    GnssSample sample_gnss() {
        GnssSample g;
        g.timestamp_us = st_.time_us;
        g.pos_ned_m = {
            st_.pos_ned_m.x + norm_(rng_) * 0.15f,
            st_.pos_ned_m.y + norm_(rng_) * 0.15f,
            st_.pos_ned_m.z + norm_(rng_) * 0.25f
        };
        g.vel_ned_mps = {
            st_.vel_ned_mps.x + norm_(rng_) * 0.05f,
            st_.vel_ned_mps.y + norm_(rng_) * 0.05f,
            st_.vel_ned_mps.z + norm_(rng_) * 0.08f
        };
        return g;
    }

    const TrueVehicleState& truth() const { return st_; }

private:
    SimConfig cfg_;
    TrueVehicleState st_{};
    Vec3 last_specific_force_body_{0.0f, 0.0f, -kGravity};
    std::mt19937 rng_;
    std::normal_distribution<float> norm_;
};

}  // namespace aeroforge::sim
