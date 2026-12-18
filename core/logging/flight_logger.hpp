#pragma once
#include <cstdint>
#include <fstream>
#include <string>
#include "core/bus/topic_bus.hpp"

namespace aeroforge::logging {

struct LogRecord {
    uint64_t timestamp_us = 0;
    float roll = 0, pitch = 0, yaw = 0;
    float pos_x = 0, pos_y = 0, alt = 0;
    float gyro_x = 0, gyro_y = 0, gyro_z = 0;
    float m0 = 0, m1 = 0, m2 = 0, m3 = 0;
};

class FlightLogger {
public:
    bool open_csv(const std::string& path, const std::string& airframe, const std::string& est, const std::string& ctrl) {
        out_.open(path);
        if (!out_.is_open()) return false;
        out_ << "# AeroForge ULog-CSV v3.0 | airframe=" << airframe << " estimator=" << est << " controller=" << ctrl << "\n";
        out_ << "timestamp_us,roll_rad,pitch_rad,yaw_rad,x_m,y_m,alt_m,gx,gy,gz,m0,m1,m2,m3\n";
        count_ = 0;
        return true;
    }

    void write(const LogRecord& r) {
        if (!out_.is_open()) return;
        out_ << r.timestamp_us << "," << r.roll << "," << r.pitch << "," << r.yaw << ","
             << r.pos_x << "," << r.pos_y << "," << r.alt << ","
             << r.gyro_x << "," << r.gyro_y << "," << r.gyro_z << ","
             << r.m0 << "," << r.m1 << "," << r.m2 << "," << r.m3 << "\n";
        count_++;
    }

    uint32_t record_count() const { return count_; }
    void close() { if (out_.is_open()) out_.close(); }

private:
    std::ofstream out_;
    uint32_t count_ = 0;
};

}  // namespace aeroforge::logging
