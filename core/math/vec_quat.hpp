#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace aeroforge {

constexpr float kPi = 3.14159265358979323846f;
constexpr float kGravity = 9.80665f;

inline float clampf(float v, float lo, float hi) {
    return std::max(lo, std::min(hi, v));
}

struct Vec3 {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;

    Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
    Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
    Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }
    Vec3& operator+=(const Vec3& o) { x += o.x; y += o.y; z += o.z; return *this; }

    float dot(const Vec3& o) const { return x * o.x + y * o.y + z * o.z; }
    Vec3 cross(const Vec3& o) const {
        return {
            y * o.z - z * o.y,
            z * o.x - x * o.z,
            x * o.y - y * o.x
        };
    }
    float norm() const { return std::sqrt(x * x + y * y + z * z); }
    Vec3 normalized() const {
        float n = norm();
        return (n > 1e-6f) ? (*this * (1.0f / n)) : Vec3{0.0f, 0.0f, 0.0f};
    }
};

struct EulerAngles {
    float roll = 0.0f;   // rad
    float pitch = 0.0f;  // rad
    float yaw = 0.0f;    // rad
};

struct Quat {
    float w = 1.0f;
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;

    void normalize() {
        float n = std::sqrt(w * w + x * x + y * y + z * z);
        if (n > 1e-6f) {
            float inv = 1.0f / n;
            w *= inv; x *= inv; y *= inv; z *= inv;
        } else {
            w = 1.0f; x = y = z = 0.0f;
        }
    }

    Quat conjugate() const { return {w, -x, -y, -z}; }

    Quat operator*(const Quat& q) const {
        return {
            w * q.w - x * q.x - y * q.y - z * q.z,
            w * q.x + x * q.w + y * q.z - z * q.y,
            w * q.y - x * q.z + y * q.w + z * q.x,
            w * q.z + x * q.y - y * q.x + z * q.w
        };
    }

    Vec3 rotate(const Vec3& v) const {
        Quat qv{0.0f, v.x, v.y, v.z};
        Quat r = (*this) * qv * conjugate();
        return {r.x, r.y, r.z};
    }

    static Quat from_euler(float roll, float pitch, float yaw) {
        float cr = std::cos(roll * 0.5f), sr = std::sin(roll * 0.5f);
        float cp = std::cos(pitch * 0.5f), sp = std::sin(pitch * 0.5f);
        float cy = std::cos(yaw * 0.5f), sy = std::sin(yaw * 0.5f);
        return {
            cr * cp * cy + sr * sp * sy,
            sr * cp * cy - cr * sp * sy,
            cr * sp * cy + sr * cp * sy,
            cr * cp * sy - sr * sp * cy
        };
    }

    EulerAngles to_euler() const {
        EulerAngles e;
        float sinr = 2.0f * (w * x + y * z);
        float cosr = 1.0f - 2.0f * (x * x + y * y);
        e.roll = std::atan2(sinr, cosr);

        float sinp = 2.0f * (w * y - z * x);
        e.pitch = (std::abs(sinp) >= 1.0f) ? std::copysign(kPi * 0.5f, sinp) : std::asin(sinp);

        float siny = 2.0f * (w * z + x * y);
        float cosy = 1.0f - 2.0f * (y * y + z * z);
        e.yaw = std::atan2(siny, cosy);
        return e;
    }

    void integrate_gyro(const Vec3& omega, float dt) {
        Quat dq{
            0.5f * (-x * omega.x - y * omega.y - z * omega.z),
            0.5f * ( w * omega.x + y * omega.z - z * omega.y),
            0.5f * ( w * omega.y - x * omega.z + z * omega.x),
            0.5f * ( w * omega.z + x * omega.y - y * omega.x)
        };
        w += dq.w * dt;
        x += dq.x * dt;
        y += dq.y * dt;
        z += dq.z * dt;
        normalize();
    }
};

}  // namespace aeroforge
