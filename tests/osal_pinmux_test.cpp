#include <iostream>
#include <cassert>
#include "../core/osal/osal.hpp"
#include "../core/osal/pinmux_validator.hpp"

using namespace aeroforge::osal;

int main() {
    // 1. Verify all 8 OS/RTOS profiles & STM32H743 1024KB RAM budget
    const TargetOS all_os[] = {
        TargetOS::NUTTX, TargetOS::CHIBIOS, TargetOS::ZEPHYR, TargetOS::FREERTOS,
        TargetOS::RT_THREAD, TargetOS::BAREMETAL, TargetOS::RUST_EMBASSY, TargetOS::LINUX_RT
    };
    for (auto os : all_os) {
        SchedulerRegistry reg(os);
        reg.register_task({"rate_ctrl", TaskPriority::RATE_CONTROL, 8192, 4000, 0});
        reg.register_task({"es_ekf",    TaskPriority::ESTIMATOR,   16384,  500, 0});
        reg.register_task({"mavlink",   TaskPriority::TELEMETRY,    8192,  100, 0});
        const auto& prof = get_os_profile(os);
        assert(prof.worst_case_jitter_us > 0.0f);
        if (os != TargetOS::LINUX_RT) {
            assert(reg.validate_stack_budget(1024));
        }
    }

    // 2. Clean STM32H743 FMUv6X Pinmux/DMA table -> 0 errors
    std::vector<PeripheralBinding> clean_board = {
        {"IMU1_ICM42688P", "PA5",  "SPI1",     "DMA1_Stream0", true},
        {"IMU2_BMI088",    "PB13", "SPI2",     "DMA1_Stream1", true},
        {"MOTOR1_DSHOT",   "PE9",  "TIM1_CH1", "DMA1_Stream2", true},
        {"MOTOR2_DSHOT",   "PE11", "TIM1_CH2", "DMA1_Stream3", true},
        {"COMPANION_UART", "PA0",  "UART4",    "DMA2_Stream0", false}
    };
    auto clean_diags = PinmuxValidator::validate(clean_board);
    assert(clean_diags.empty());

    // 3. Intentional DMA collision + SPI1 contention -> must flag ERROR and WARNING
    std::vector<PeripheralBinding> bad_board = clean_board;
    bad_board.push_back({"BLACKBOX_FLASH", "PA4", "SPI1", "DMA1_Stream0", false});
    auto bad_diags = PinmuxValidator::validate(bad_board);
    bool found_dma_err = false, found_spi_warn = false;
    for (const auto& d : bad_diags) {
        if (d.code == "DMA_COLLISION" && d.severity == "ERROR") found_dma_err = true;
        if (d.code == "SPI_BUS_CONTENTION" && d.severity == "WARNING") found_spi_warn = true;
    }
    assert(found_dma_err && found_spi_warn);

    std::cout << "[PASS] OSAL (8 RTOS/OS targets) + Pinmux/DMA Conflict Validator verified.\n";
    return 0;
}
