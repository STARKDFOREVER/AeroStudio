#pragma once
#include <memory>
#include <string>
#include "core/bus/topic_bus.hpp"

namespace aeroforge {

class IEstimator {
public:
    virtual ~IEstimator() = default;
    virtual const char* name() const = 0;
    virtual void reset() = 0;
    virtual AttitudeState update(const ImuSample& imu, const BaroSample& baro, const GnssSample& gnss, float dt) = 0;
};

// 1. Lightweight Complementary Filter
class ComplementaryEstimator : public IEstimator {
public:
    const char* name() const override { return "complementary"; }
    void reset() override { state_ = AttitudeState{}; }

    AttitudeState update(const ImuSample& imu, const BaroSample& baro, const GnssSample& gnss, float dt) override {
        state_.timestamp_us = imu.timestamp_us;
        state_.rate_rps = imu.gyro_rps;
        state_.q.integrate_gyro(imu.gyro_rps, dt);
        EulerAngles e = state_.q.to_euler();

        float acc_roll = std::atan2(-imu.accel_mps2.y, -imu.accel_mps2.z);
        float acc_pitch = std::atan2(imu.accel_mps2.x, std::max(0.1f, -imu.accel_mps2.z));

        const float alpha = 0.9965f;
        e.roll = alpha * e.roll + (1.0f - alpha) * acc_roll;
        e.pitch = alpha * e.pitch + (1.0f - alpha) * acc_pitch;
        state_.q = Quat::from_euler(e.roll, e.pitch, e.yaw);
        state_.euler = e;

        state_.pos_ned_m.x = 0.92f * state_.pos_ned_m.x + 0.08f * gnss.pos_ned_m.x;
        state_.pos_ned_m.y = 0.92f * state_.pos_ned_m.y + 0.08f * gnss.pos_ned_m.y;
        float baro_z = -baro.altitude_m;
        state_.vel_ned_mps.z = (baro_z - state_.pos_ned_m.z) / std::max(dt, 1e-3f) * 0.1f + 0.9f * state_.vel_ned_mps.z;
        state_.pos_ned_m.z = 0.90f * state_.pos_ned_m.z + 0.10f * baro_z;
        state_.vel_ned_mps.x = gnss.vel_ned_mps.x;
        state_.vel_ned_mps.y = gnss.vel_ned_mps.y;
        return state_;
    }

private:
    AttitudeState state_{};
};

// 2. Mahony Nonlinear PI Attitude Observer
class MahonyEstimator : public IEstimator {
public:
    const char* name() const override { return "mahony"; }
    void reset() override { state_ = AttitudeState{}; err_int_ = {}; }

    AttitudeState update(const ImuSample& imu, const BaroSample& baro, const GnssSample& gnss, float dt) override {
        state_.timestamp_us = imu.timestamp_us;
        Vec3 acc_n = imu.accel_mps2.normalized();
        // Predicted gravity in body frame (NED: down = +z, specific force at rest = -g_z)
        Vec3 g_body = state_.q.conjugate().rotate({0.0f, 0.0f, -1.0f});
        Vec3 err = acc_n.cross(g_body);
        err_int_ += err * (ki_ * dt);
        Vec3 omega_corr = imu.gyro_rps + err * kp_ + err_int_;

        state_.q.integrate_gyro(omega_corr, dt);
        state_.euler = state_.q.to_euler();
        state_.rate_rps = imu.gyro_rps - state_.gyro_bias;
        state_.gyro_bias = err_int_ * -1.0f;

        Vec3 acc_world = state_.q.rotate(imu.accel_mps2) + Vec3{0.0f, 0.0f, kGravity};
        state_.vel_ned_mps += acc_world * dt;
        state_.pos_ned_m += state_.vel_ned_mps * dt;

        // Fuse GNSS + Baro
        state_.pos_ned_m.x += 0.06f * (gnss.pos_ned_m.x - state_.pos_ned_m.x);
        state_.pos_ned_m.y += 0.06f * (gnss.pos_ned_m.y - state_.pos_ned_m.y);
        state_.vel_ned_mps.x += 0.10f * (gnss.vel_ned_mps.x - state_.vel_ned_mps.x);
        state_.vel_ned_mps.y += 0.10f * (gnss.vel_ned_mps.y - state_.vel_ned_mps.y);
        float z_meas = -baro.altitude_m;
        float z_err = z_meas - state_.pos_ned_m.z;
        state_.pos_ned_m.z += 0.08f * z_err;
        state_.vel_ned_mps.z += 0.20f * z_err;
        return state_;
    }

private:
    AttitudeState state_{};
    Vec3 err_int_{};
    float kp_ = 1.6f;
    float ki_ = 0.08f;
};

// 3. Error-State Extended Kalman Filter (ES-EKF) with online gyro bias & NED kinematics
class ESEKFEstimator : public IEstimator {
public:
    const char* name() const override { return "es_ekf"; }
    void reset() override {
        state_ = AttitudeState{};
        p_att_ = 0.05f;
        p_bias_ = 0.01f;
        p_pos_ = 1.0f;
        p_vel_ = 0.5f;
    }

    AttitudeState update(const ImuSample& imu, const BaroSample& baro, const GnssSample& gnss, float dt) override {
        state_.timestamp_us = imu.timestamp_us;
        Vec3 omega = imu.gyro_rps - state_.gyro_bias;
        state_.rate_rps = omega;

        // 1) Nominal state propagation on SO(3) + NED kinematics
        state_.q.integrate_gyro(omega, dt);
        Vec3 acc_world = state_.q.rotate(imu.accel_mps2) + Vec3{0.0f, 0.0f, kGravity};
        state_.vel_ned_mps += acc_world * dt;
        state_.pos_ned_m += state_.vel_ned_mps * dt + acc_world * (0.5f * dt * dt);

        // Covariance prediction (diagonalized fast embedded ES-EKF)
        p_att_ += q_gyro_ * dt;
        p_bias_ += q_bias_ * dt;
        p_vel_ += q_acc_ * dt;
        p_pos_ += p_vel_ * dt;

        // 2) Accelerometer tilt measurement update (only when near 1g)
        float acc_norm = imu.accel_mps2.norm();
        if (std::abs(acc_norm - kGravity) < 3.5f) {
            Vec3 acc_u = imu.accel_mps2 * (1.0f / std::max(acc_norm, 1e-3f));
            Vec3 g_pred = state_.q.conjugate().rotate({0.0f, 0.0f, -1.0f});
            Vec3 innov = acc_u.cross(g_pred);
            float k_att = clampf(p_att_ / (p_att_ + r_acc_), 0.001f, 0.0045f);
            float k_bias = clampf(p_bias_ / (p_att_ + r_acc_) * 0.25f, 0.0002f, 0.002f);
            state_.q.integrate_gyro(innov * (k_att / std::max(dt, 1e-4f)), dt);
            state_.gyro_bias += innov * (-k_bias * dt);
            p_att_ = std::max(0.004f, p_att_ * (1.0f - k_att));
            p_bias_ = std::max(0.0004f, p_bias_ * (1.0f - k_bias));
        }

        // 3) Baro altitude & GNSS horizontal fusion
        float k_pos = p_pos_ / (p_pos_ + r_gnss_pos_);
        float k_vel = p_vel_ / (p_vel_ + r_gnss_vel_);
        if (gnss.fix_type >= 3) {
            state_.pos_ned_m.x += k_pos * (gnss.pos_ned_m.x - state_.pos_ned_m.x);
            state_.pos_ned_m.y += k_pos * (gnss.pos_ned_m.y - state_.pos_ned_m.y);
            state_.vel_ned_mps.x += k_vel * (gnss.vel_ned_mps.x - state_.vel_ned_mps.x);
            state_.vel_ned_mps.y += k_vel * (gnss.vel_ned_mps.y - state_.vel_ned_mps.y);
        }

        float z_baro = -baro.altitude_m;
        float k_baro = p_pos_ / (p_pos_ + r_baro_);
        float z_innov = z_baro - state_.pos_ned_m.z;
        state_.pos_ned_m.z += k_baro * z_innov;
        state_.vel_ned_mps.z += (k_baro * 1.4f) * z_innov;

        p_pos_ = std::max(0.08f, p_pos_ * (1.0f - k_pos * 0.5f));
        p_vel_ = std::max(0.05f, p_vel_ * (1.0f - k_vel * 0.5f));

        state_.euler = state_.q.to_euler();
        return state_;
    }

private:
    AttitudeState state_{};
    float p_att_ = 0.05f, p_bias_ = 0.01f, p_pos_ = 1.0f, p_vel_ = 0.5f;
    float q_gyro_ = 0.008f, q_bias_ = 0.0005f, q_acc_ = 0.05f;
    float r_acc_ = 12.0f, r_baro_ = 0.25f, r_gnss_pos_ = 0.6f, r_gnss_vel_ = 0.25f;
};

inline std::unique_ptr<IEstimator> make_estimator(const std::string& type) {
    if (type == "complementary") return std::make_unique<ComplementaryEstimator>();
    if (type == "mahony") return std::make_unique<MahonyEstimator>();
    return std::make_unique<ESEKFEstimator>();
}

}  // namespace aeroforge
