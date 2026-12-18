#pragma once
#include <array>
#include <cmath>
#include "core/math/vec_quat.hpp"

namespace aeroforge {

class IFilter1D {
public:
    virtual ~IFilter1D() = default;
    virtual float apply(float x) = 0;
    virtual void reset() = 0;
};

class PT1Filter : public IFilter1D {
public:
    PT1Filter(float cutoff_hz, float sample_hz) {
        float rc = 1.0f / (2.0f * kPi * std::max(1.0f, cutoff_hz));
        float dt = 1.0f / std::max(1.0f, sample_hz);
        alpha_ = dt / (rc + dt);
    }
    float apply(float x) override {
        y_ += alpha_ * (x - y_);
        return y_;
    }
    void reset() override { y_ = 0.0f; }
private:
    float alpha_ = 0.2f;
    float y_ = 0.0f;
};

class BiquadFilter : public IFilter1D {
public:
    void configure_lpf(float cutoff_hz, float sample_hz, float q = 0.7071f) {
        float omega = 2.0f * kPi * cutoff_hz / sample_hz;
        float sn = std::sin(omega), cs = std::cos(omega);
        float alpha = sn / (2.0f * q);
        float a0 = 1.0f + alpha;
        b0_ = ((1.0f - cs) * 0.5f) / a0;
        b1_ = (1.0f - cs) / a0;
        b2_ = b0_;
        a1_ = (-2.0f * cs) / a0;
        a2_ = (1.0f - alpha) / a0;
    }

    void configure_notch(float center_hz, float sample_hz, float q = 4.0f) {
        center_hz = clampf(center_hz, 20.0f, sample_hz * 0.45f);
        float omega = 2.0f * kPi * center_hz / sample_hz;
        float sn = std::sin(omega), cs = std::cos(omega);
        float alpha = sn / (2.0f * q);
        float a0 = 1.0f + alpha;
        b0_ = 1.0f / a0;
        b1_ = (-2.0f * cs) / a0;
        b2_ = 1.0f / a0;
        a1_ = (-2.0f * cs) / a0;
        a2_ = (1.0f - alpha) / a0;
    }

    float apply(float x) override {
        float y = b0_ * x + z1_;
        z1_ = b1_ * x - a1_ * y + z2_;
        z2_ = b2_ * x - a2_ * y;
        return y;
    }

    void reset() override { z1_ = z2_ = 0.0f; }

private:
    float b0_ = 1.0f, b1_ = 0.0f, b2_ = 0.0f;
    float a1_ = 0.0f, a2_ = 0.0f;
    float z1_ = 0.0f, z2_ = 0.0f;
};

// Bidirectional DShot RPM Harmonic Filter (3 harmonics per motor)
class RPMHarmonicFilter {
public:
    explicit RPMHarmonicFilter(float sample_hz) : sample_hz_(sample_hz) {
        for (auto& f : notches_) f.configure_notch(150.0f, sample_hz_, 5.0f);
    }

    void update_rpm(float rpm) {
        float fundamental_hz = std::max(30.0f, rpm / 60.0f);
        for (size_t h = 0; h < 3; ++h) {
            notches_[h].configure_notch(fundamental_hz * static_cast<float>(h + 1), sample_hz_, 5.0f);
        }
    }

    float apply(float x) {
        float out = x;
        for (auto& f : notches_) out = f.apply(out);
        return out;
    }

private:
    float sample_hz_;
    std::array<BiquadFilter, 3> notches_;
};

}  // namespace aeroforge
