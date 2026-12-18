#pragma once
#include <cstdint>
#include <cstring>
#include <string>
#include "core/bus/topic_bus.hpp"
#include "core/comms/comms_stack.hpp"

namespace aeroforge::sim {

// Gazebo Harmonic / ArduPilot-JSON compatible Lockstep UDP Bridge
struct GazeboServoPacket {
    uint16_t magic = 0x475A;  // "GZ"
    uint16_t frame_rate = 500;
    uint32_t frame_count = 0;
    float pwm[8]{};
};

// JSBSim FDM UDP Control Packet (Fixed-Wing / VTOL external aerodynamics)
struct JSBSimControlPacket {
    double aileron = 0.0;
    double elevator = 0.0;
    double rudder = 0.0;
    double throttle = 0.0;
};

class ExternalSimBridge {
public:
    ExternalSimBridge(std::string host, uint16_t tx_port, uint16_t rx_port)
        : udp_(std::move(host), tx_port, rx_port) {}

    bool connect() { return udp_.open(); }
    void disconnect() { udp_.close(); }

    bool send_gazebo_actuators(const ActuatorOutput& act, uint32_t step_idx) {
        GazeboServoPacket pkt;
        pkt.frame_count = step_idx;
        for (int i = 0; i < 8; ++i) pkt.pwm[i] = act.channels[i];
        return udp_.write_bytes(reinterpret_cast<const uint8_t*>(&pkt), sizeof(pkt)) == sizeof(pkt);
    }

    bool send_jsbsim_controls(const ActuatorOutput& act) {
        JSBSimControlPacket pkt;
        pkt.throttle = act.channels[0];
        pkt.aileron  = (act.channels[1] - 0.5) * 2.0;
        pkt.elevator = (act.channels[2] - 0.5) * 2.0;
        pkt.rudder   = (act.channels[3] - 0.5) * 2.0;
        return udp_.write_bytes(reinterpret_cast<const uint8_t*>(&pkt), sizeof(pkt)) == sizeof(pkt);
    }

private:
    comms::UdpTransport udp_;
};

}  // namespace aeroforge::sim
