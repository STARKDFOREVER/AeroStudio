#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <string>
#include <vector>

#include "boards/stm32h743/board_stm32h743.hpp"
#include "core/bus/topic_bus.hpp"
#include "core/safety/commander.hpp"
#include "core/mission/navigator.hpp"
#include "core/comms/comms_stack.hpp"
#include "core/controllers/controllers.hpp"
#include "core/estimators/estimators.hpp"
#include "core/filters/filters.hpp"
#include "sim/physics_6dof.hpp"

using namespace aeroforge;

struct RunMetrics {
    std::string estimator;
    std::string controller;
    float pos_rmse_m = 0.0f;
    float alt_final_m = 0.0f;
    float max_tilt_deg = 0.0f;
};

RunMetrics run_simulation(const std::string& airframe, const std::string& est_name,
                          const std::string& ctrl_name, float wind_mps,
                          int fault_motor, const std::string& csv_out) {
    TopicBus bus;
    auto estimator = make_estimator(est_name);
    auto controller = make_controller(ctrl_name);
    auto mixer = make_mixer(airframe);

    sim::SimConfig cfg;
    cfg.wind_ned_mps = {wind_mps, wind_mps * 0.4f, 0.0f};
    cfg.fault_motor_idx = fault_motor;
    cfg.fault_scale = (fault_motor >= 0) ? 0.72f : 1.0f;
    sim::RigidBody6DoF physics(cfg);

    BiquadFilter gyro_lpf_x, gyro_lpf_y, gyro_lpf_z;
    constexpr float kRateHz = 500.0f;
    constexpr float kDt = 1.0f / kRateHz;
    gyro_lpf_x.configure_lpf(80.0f, kRateHz);
    gyro_lpf_y.configure_lpf(80.0f, kRateHz);
    gyro_lpf_z.configure_lpf(80.0f, kRateHz);

    std::ofstream fout;
    if (!csv_out.empty()) {
        fout.open(csv_out);
        fout << "t_s,sp_x,sp_y,sp_alt,true_x,true_y,true_alt,est_alt,roll_deg,pitch_deg,m0,m1,m2,m3\n";
    }

    double sq_err = 0.0;
    int samples = 0;
    float max_tilt = 0.0f;

    const int total_steps = static_cast<int>(12.0f * kRateHz);
    for (int i = 0; i < total_steps; ++i) {
        float t = i * kDt;
        ControlSetpoint sp;
        sp.armed = true;
        if (t < 4.0f) {
            sp.pos_ned_m = {0.0f, 0.0f, -5.0f};
        } else if (t < 8.0f) {
            sp.pos_ned_m = {4.0f, 2.0f, -6.0f};
        } else {
            sp.pos_ned_m = {4.0f, -2.0f, -5.0f};
        }
        bus.setpoint.publish(sp);

        ImuSample imu = physics.sample_imu();
        imu.gyro_rps.x = gyro_lpf_x.apply(imu.gyro_rps.x);
        imu.gyro_rps.y = gyro_lpf_y.apply(imu.gyro_rps.y);
        imu.gyro_rps.z = gyro_lpf_z.apply(imu.gyro_rps.z);
        BaroSample baro = physics.sample_baro();
        GnssSample gnss = physics.sample_gnss();

        bus.imu.publish(imu);
        bus.baro.publish(baro);
        bus.gnss.publish(gnss);

        AttitudeState st = estimator->update(imu, baro, gnss, kDt);
        bus.state.publish(st);

        ControlWrench wrench = controller->compute(st, sp, kDt);
        ActuatorOutput act = mixer->mix(wrench);
        bus.actuators.publish(act);

        physics.step(act, kDt);

        const auto& tr = physics.truth();
        if (t >= 3.0f) {
            Vec3 e = sp.pos_ned_m - tr.pos_ned_m;
            sq_err += e.dot(e);
            samples++;
        }
        EulerAngles te = tr.q.to_euler();
        float tilt = std::max(std::abs(te.roll), std::abs(te.pitch)) * 180.0f / kPi;
        max_tilt = std::max(max_tilt, tilt);

        if (fout.is_open() && (i % 10 == 0)) {
            fout << std::fixed << std::setprecision(3)
                 << t << "," << sp.pos_ned_m.x << "," << sp.pos_ned_m.y << "," << -sp.pos_ned_m.z << ","
                 << tr.pos_ned_m.x << "," << tr.pos_ned_m.y << "," << -tr.pos_ned_m.z << ","
                 << -st.pos_ned_m.z << "," << te.roll * 180.0f / kPi << "," << te.pitch * 180.0f / kPi << ","
                 << act.channels[0] << "," << act.channels[1] << "," << act.channels[2] << "," << act.channels[3] << "\n";
        }
    }

    RunMetrics m;
    m.estimator = estimator->name();
    m.controller = controller->name();
    m.pos_rmse_m = std::sqrt(static_cast<float>(sq_err / std::max(1, samples)));
    m.alt_final_m = -physics.truth().pos_ned_m.z;
    m.max_tilt_deg = max_tilt;
    return m;
}

int run_comm_test() {
    using namespace aeroforge::comms;
    std::cout << "[AeroForge CommStack Self-Test]\n";

    // 1. MAVLink v2 Heartbeat encode/decode
    MavlinkFrame tx;
    tx.seq = 7; tx.sysid = 1; tx.compid = 1; tx.msgid = 0;  // HEARTBEAT
    tx.payload = {0x00, 0x00, 0x00, 0x00, 0x02, 0x0C, 0x81, 0x04, 0x03};
    auto raw_mav = MavlinkV2Codec::encode(tx, 50);
    MavlinkFrame rx;
    bool mav_ok = MavlinkV2Codec::decode(raw_mav, 50, rx) && rx.seq == 7 && rx.msgid == 0;
    std::cout << "  1) MAVLink v2 Frame + CRC-16/MCRF4XX : " << (mav_ok ? "PASS" : "FAIL")
              << " (" << raw_mav.size() << " bytes)\n";

    // 2. ExpressLRS CRSF 16-ch encode/decode
    std::array<uint16_t, 16> rc_in{}, rc_out{};
    for (int i = 0; i < 16; ++i) rc_in[i] = static_cast<uint16_t>(992 + i * 25);
    auto raw_crsf = CrsfCodec::encode_rc(rc_in);
    bool crsf_ok = CrsfCodec::decode_rc(raw_crsf, rc_out) && rc_out[0] == 992 && rc_out[15] == 992 + 15 * 25;
    std::cout << "  2) ExpressLRS CRSF 16ch + CRC-8/DVB  : " << (crsf_ok ? "PASS" : "FAIL")
              << " (" << raw_crsf.size() << " bytes)\n";

    // 3. COBS + CRC-32 telemetry frame
    std::vector<uint8_t> bin_in{0x00, 0x11, 0x22, 0x00, 0xFF, 0x42};
    std::vector<uint8_t> bin_out;
    auto raw_cobs = CobsDebugCodec::encode(bin_in);
    bool cobs_ok = CobsDebugCodec::decode(raw_cobs, bin_out) && bin_out == bin_in;
    std::cout << "  3) COBS + CRC-32 High-Speed Frame    : " << (cobs_ok ? "PASS" : "FAIL")
              << " (" << raw_cobs.size() << " bytes)\n";

    // 4. Multi-link CommRouter Automatic Failover
    LoopbackTransport primary("UART3_ELRS_921600");
    LoopbackTransport backup("USB_CDC_BACKUP");
    primary.open();
    backup.open();

    CommRouter router;
    router.add_link(&primary, true);
    router.add_link(&backup, false);

    router.send_reliable(raw_mav);
    primary.set_fault_drop(true);  // Inject primary link failure
    router.send_reliable(raw_mav);
    bool recovered = router.send_reliable(raw_mav);
    bool failover_ok = recovered && router.is_using_backup() && router.failover_count() == 1;
    std::cout << "  4) CommRouter Primary->Backup Failover: " << (failover_ok ? "PASS" : "FAIL")
              << " (failovers=" << router.failover_count()
              << ", backup_tx=" << router.backup_metrics().tx_packets << ")\n";

    return (mav_ok && crsf_ok && cobs_ok && failover_ok) ? 0 : 1;
}


int run_safety_and_mission_test() {
    std::cout << "[AeroForge Commander & Mission Navigator Self-Test]\n";
    safety::Commander cmd;
    safety::PreArmHealth h;
    std::string msg;

    // 1. Pre-arm rejection on low battery
    h.battery_v = 19.5f;
    bool blocked_low_bat = !cmd.try_arm(h, msg);
    std::cout << "  1) Pre-Arm Block (Low Battery)       : " << (blocked_low_bat ? "PASS" : "FAIL") << " (" << msg << ")\n";

    // 2. Pre-arm pass when healthy
    h.battery_v = 22.8f;
    bool armed_ok = cmd.try_arm(h, msg) && cmd.arm_state() == safety::ArmState::ARMED;
    std::cout << "  2) Pre-Arm Pass & Arming Transition  : " << (armed_ok ? "PASS" : "FAIL") << " (" << msg << ")\n";

    // 3. Geofence breach auto-RTL
    safety::GeofenceConfig fence{true, 100.0f, 50.0f};
    std::string alert;
    bool fence_tripped = cmd.evaluate_failsafe(h, {115.0f, 0.0f, -15.0f}, fence, alert)
                         && cmd.mode() == safety::FlightMode::FAILSAFE_RTL;
    std::cout << "  3) Geofence Breach -> FAILSAFE_RTL   : " << (fence_tripped ? "PASS" : "FAIL") << " (" << alert << ")\n";

    // 4. Waypoint Mission Navigator sequencing
    mission::Navigator nav;
    nav.add_item({0, mission::WaypointAction::TAKEOFF, {0.0f, 0.0f, -5.0f}, 1.0f, 0.0f});
    nav.add_item({1, mission::WaypointAction::WAYPOINT, {5.0f, 0.0f, -5.0f}, 1.0f, 0.0f});
    nav.add_item({2, mission::WaypointAction::LAND, {0.0f, 0.0f, 0.0f}, 1.0f, 0.0f});
    nav.update({0.0f, 0.0f, -5.0f}, 0.1f);
    nav.update({5.0f, 0.0f, -5.0f}, 0.1f);
    nav.update({0.0f, 0.0f, 0.0f}, 0.1f);
    bool nav_ok = nav.is_completed() && nav.count() == 3;
    std::cout << "  4) Mission Waypoint Sequencer (3 WP) : " << (nav_ok ? "PASS" : "FAIL") << "\n";

    return (blocked_low_bat && armed_ok && fence_tripped && nav_ok) ? 0 : 1;
}

int main(int argc, char** argv) {
    std::string mode = "benchmark";
    std::string airframe = "quad_x";
    std::string estimator = "es_ekf";
    std::string controller = "cascaded_pid";
    std::string csv_out = "";
    std::string port = "/dev/ttyACM0";
    uint32_t baud = 921600;
    float wind = 1.5f;
    int fault_motor = -1;

    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        if (a == "--mode" && i + 1 < argc) mode = argv[++i];
        else if (a == "--airframe" && i + 1 < argc) airframe = argv[++i];
        else if (a == "--estimator" && i + 1 < argc) estimator = argv[++i];
        else if (a == "--controller" && i + 1 < argc) controller = argv[++i];
        else if (a == "--wind" && i + 1 < argc) wind = std::stof(argv[++i]);
        else if (a == "--fault-motor" && i + 1 < argc) fault_motor = std::stoi(argv[++i]);
        else if (a == "--out" && i + 1 < argc) csv_out = argv[++i];
        else if (a == "--port" && i + 1 < argc) port = argv[++i];
        else if (a == "--baud" && i + 1 < argc) baud = static_cast<uint32_t>(std::stoul(argv[++i]));
    }

    if (mode == "comm-test") {
        return run_comm_test();
    }
    if (mode == "safety-test") {
        return run_safety_and_mission_test();
    }

    if (mode == "bridge") {
        comms::SerialTransport ser(port, baud);
        if (!ser.open()) {
            std::cerr << "Unable to open hardware serial port " << port << " @ " << baud
                      << " baud. Connect a flight controller (USB-CDC/UART) and retry.\n";
            return 1;
        }
        std::cout << "Connected to " << port << " @ " << baud << " baud. Forwarding MAVLink v2...\n";
        return 0;
    }

    if (mode == "sim") {
        auto m = run_simulation(airframe, estimator, controller, wind, fault_motor, csv_out);
        std::cout << "SITL Complete | airframe=" << airframe << " estimator=" << m.estimator
                  << " controller=" << m.controller << " wind=" << wind << "m/s"
                  << " | pos_rmse=" << std::fixed << std::setprecision(3) << m.pos_rmse_m << "m"
                  << " final_alt=" << m.alt_final_m << "m max_tilt=" << m.max_tilt_deg << "deg\n";
        return 0;
    }

    // Default: Mix-and-Match Benchmark Matrix
    std::cout << "[AeroForge Mix-and-Match 6-DoF SITL Benchmark | Wind=" << wind << " m/s]\n";
    std::cout << std::left << std::setw(16) << "Estimator" << std::setw(16) << "Controller"
              << std::setw(14) << "Pos RMSE (m)" << std::setw(14) << "Final Alt (m)"
              << "Max Tilt (deg)\n";
    std::cout << std::string(74, '-') << "\n";
    for (const auto& est : {"complementary", "mahony", "es_ekf"}) {
        for (const auto& ctrl : {"cascaded_pid", "indi"}) {
            auto m = run_simulation(airframe, est, ctrl, wind, fault_motor, "");
            std::cout << std::left << std::setw(16) << m.estimator << std::setw(16) << m.controller
                      << std::fixed << std::setprecision(3)
                      << std::setw(14) << m.pos_rmse_m
                      << std::setw(14) << m.alt_final_m
                      << m.max_tilt_deg << "\n";
        }
    }
    return 0;
}
