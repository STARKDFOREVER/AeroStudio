#pragma once
#include <cmath>
#include <cstdint>
#include <vector>
#include "core/bus/topic_bus.hpp"

namespace aeroforge::mission {

enum class WaypointAction : uint8_t {
    TAKEOFF = 0,
    WAYPOINT,
    LOITER,
    RTL,
    LAND
};

struct MissionItem {
    uint16_t seq = 0;
    WaypointAction action = WaypointAction::WAYPOINT;
    Vec3 pos_ned_m{};
    float acceptance_radius_m = 1.0f;
    float hold_time_s = 0.0f;
};

class Navigator {
public:
    void clear() { items_.clear(); idx_ = 0; hold_elapsed_s_ = 0.0f; completed_ = false; }
    void add_item(const MissionItem& item) { items_.push_back(item); }
    size_t count() const { return items_.size(); }
    size_t current_index() const { return idx_; }
    bool is_completed() const { return completed_; }

    ControlSetpoint update(const Vec3& current_pos_ned, float dt) {
        ControlSetpoint sp;
        sp.armed = true;
        if (items_.empty()) return sp;
        if (idx_ >= items_.size()) {
            completed_ = true;
            sp.pos_ned_m = items_.back().pos_ned_m;
            return sp;
        }
        const auto& cur = items_[idx_];
        sp.pos_ned_m = cur.pos_ned_m;
        float dist = (cur.pos_ned_m - current_pos_ned).norm();
        if (dist <= cur.acceptance_radius_m) {
            hold_elapsed_s_ += dt;
            if (hold_elapsed_s_ >= cur.hold_time_s) {
                hold_elapsed_s_ = 0.0f;
                idx_++;
                if (idx_ >= items_.size()) completed_ = true;
            }
        }
        return sp;
    }

private:
    std::vector<MissionItem> items_;
    size_t idx_ = 0;
    float hold_elapsed_s_ = 0.0f;
    bool completed_ = false;
};

}  // namespace aeroforge::mission
