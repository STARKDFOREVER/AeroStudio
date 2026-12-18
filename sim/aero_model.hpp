#pragma once
#include <algorithm>
#include <cmath>
#include "core/math/vec_quat.hpp"

namespace aeroforge::sim {

struct AeroParams {
    float rho_kgm3 = 1.225f;
    float wing_area_m2 = 0.36f;
    float wing_span_m = 1.60f;
    float mean_chord_m = 0.225f;
    float cl0 = 0.22f;
    float cl_alpha = 5.2f;       // 1/rad
    float alpha_stall_rad = 0.26f; // ~15 deg
    float cd0 = 0.032f;
    float oswald_e = 0.82f;
    float prop_radius_m = 0.127f; // 10-inch prop
};

struct AeroWrench {
    Vec3 force_body_n{};
    Vec3 moment_body_nm{};
    float cl = 0.0f;
    float cd = 0.0f;
    float alpha_rad = 0.0f;
    float airspeed_mps = 0.0f;
};

class AerodynamicsModel {
public:
    explicit AerodynamicsModel(AeroParams p = {}) : p_(p) {}

    // Cheeseman-Bennett multicopter ground effect thrust multiplier
    float ground_effect_factor(float alt_agl_m) const {
        float h = std::max(alt_agl_m, 0.25f * p_.prop_radius_m);
        float ratio = p_.prop_radius_m / (4.0f * h);
        float denom = std::max(0.65f, 1.0f - ratio * ratio);
        return clampf(1.0f / denom, 1.0f, 1.35f);
    }

    // Nonlinear Fixed-Wing / VTOL Aerodynamics with smooth post-stall blending
    AeroWrench compute_fixed_wing(const Vec3& vel_body_air, const Vec3& omega_body,
                                  float aileron, float elevator, float rudder) const {
        AeroWrench out;
        float va = vel_body_air.norm();
        out.airspeed_mps = va;
        if (va < 0.5f) return out;

        float alpha = std::atan2(vel_body_air.z, std::max(0.5f, vel_body_air.x));
        float beta = std::asin(clampf(vel_body_air.y / va, -1.0f, 1.0f));
        out.alpha_rad = alpha;

        // Smooth sigmoid stall transition (Beard & McLain model)
        float sig = (1.0f + std::exp(-25.0f * (alpha - p_.alpha_stall_rad)) + std::exp(25.0f * (alpha + p_.alpha_stall_rad)))
                  / ((1.0f + std::exp(-25.0f * (alpha - p_.alpha_stall_rad))) * (1.0f + std::exp(25.0f * (alpha + p_.alpha_stall_rad))));
        float cl_linear = p_.cl0 + p_.cl_alpha * alpha;
        float cl_flat = 2.0f * std::copysign(1.0f, alpha) * std::sin(alpha) * std::sin(alpha) * std::cos(alpha);
        float cl = (1.0f - sig) * cl_linear + sig * cl_flat + 0.35f * elevator;

        float ar = (p_.wing_span_m * p_.wing_span_m) / std::max(0.01f, p_.wing_area_m2);
        float cd = p_.cd0 + (cl * cl) / (kPi * p_.oswald_e * ar) + 0.4f * std::sin(alpha) * std::sin(alpha);
        out.cl = cl;
        out.cd = cd;

        float qbar = 0.5f * p_.rho_kgm3 * va * va;
        float lift = qbar * p_.wing_area_m2 * cl;
        float drag = qbar * p_.wing_area_m2 * cd;
        float side = -qbar * p_.wing_area_m2 * (0.45f * beta - 0.18f * rudder);

        float ca = std::cos(alpha), sa = std::sin(alpha);
        out.force_body_n.x = -drag * ca + lift * sa;
        out.force_body_n.y = side;
        out.force_body_n.z = -drag * sa - lift * ca;

        // Pitch, roll, yaw aerodynamic moments + damping
        out.moment_body_nm.x = qbar * p_.wing_area_m2 * p_.wing_span_m * (0.14f * aileron - 0.35f * omega_body.x * p_.wing_span_m / (2.0f * va));
        out.moment_body_nm.y = qbar * p_.wing_area_m2 * p_.mean_chord_m * (-0.38f * alpha - 0.45f * elevator - 1.2f * omega_body.y * p_.mean_chord_m / (2.0f * va));
        out.moment_body_nm.z = qbar * p_.wing_area_m2 * p_.wing_span_m * (0.08f * beta - 0.12f * rudder - 0.25f * omega_body.z * p_.wing_span_m / (2.0f * va));
        return out;
    }

private:
    AeroParams p_;
};

}  // namespace aeroforge::sim
