#include <cassert>
#include <cmath>
#include <iostream>
#include "sim/aero_model.hpp"
#include "core/logging/flight_logger.hpp"

int main() {
    aeroforge::sim::AerodynamicsModel aero;

    // 1. Ground effect increases thrust near ground
    float ge_low = aero.ground_effect_factor(0.10f);
    float ge_high = aero.ground_effect_factor(5.0f);
    assert(ge_low > 1.05f && std::abs(ge_high - 1.0f) < 0.01f);

    // 2. Fixed-wing lift grows in linear regime and drops past stall
    auto w_cruise = aero.compute_fixed_wing({18.0f, 0.0f, 1.5f}, {}, 0.0f, 0.0f, 0.0f);
    auto w_stall  = aero.compute_fixed_wing({14.0f, 0.0f, 10.0f}, {}, 0.0f, 0.0f, 0.0f);
    assert(w_cruise.cl > 0.5f && w_stall.cd > w_cruise.cd * 2.0f);

    // 3. Structured FlightLogger writes records cleanly
    aeroforge::logging::FlightLogger logger;
    assert(logger.open_csv("/tmp/aeroforge_test_log.csv", "vtol", "es_ekf", "indi"));
    logger.write({1000, 0.01f, -0.02f, 0.0f, 1.0f, 2.0f, 5.0f, 0, 0, 0, 0.5f, 0.5f, 0.5f, 0.5f});
    logger.close();
    assert(logger.record_count() == 1);

    std::cout << "[AeroForge v3.0 Aero & Logger Test] PASS | "
              << "GE(0.1m)=" << ge_low << "x | Cruise CL=" << w_cruise.cl
              << " CD=" << w_cruise.cd << " | Stall CD=" << w_stall.cd << "\n";
    return 0;
}
