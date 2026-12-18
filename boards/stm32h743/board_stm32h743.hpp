#pragma once
#include <cstdint>
#include "core/hal/hal_interfaces.hpp"

namespace aeroforge::boards::stm32h743 {

// Reference Pinout & DMA Channel Map for Pixhawk FMUv6X / Sequre H743 Class FC
struct HardwareMap {
    static constexpr uint32_t kSysClkHz      = 480000000u;
    static constexpr const char* kImu1Spi    = "SPI1 (PA5/PA6/PA7, CS=PC2, DRDY=PE3) -> ICM-42688-P @ 24MHz DMA";
    static constexpr const char* kImu2Spi    = "SPI4 (PE12/PE13/PE14, CS=PE11) -> BMI088 @ 10MHz DMA";
    static constexpr const char* kBaroI2c    = "I2C1 (PB8/PB9) -> BMP390 / ICP-20100 @ 400kHz";
    static constexpr const char* kGnssUart   = "USART1 (PA9/PA10) -> u-blox M10 UBX @ 115200";
    static constexpr const char* kCrsfUart   = "USART2 (PD5/PD6) -> ExpressLRS CRSF @ 420000";
    static constexpr const char* kTelemUart  = "USART3 (PD8/PD9) -> MAVLink v2 / SiK Radio @ 921600";
    static constexpr const char* kDshotTim   = "TIM1 CH1-4 (PE9/PE11/PE13/PE14) -> Bidirectional DShot600 DMA";
    static constexpr const char* kDroneCan   = "FDCAN1 (PD0/PD1) -> DroneCAN 1Mbps / 5Mbps FD";
    static constexpr const char* kUsbCdc     = "OTG_FS (PA11/PA12) -> USB-CDC CLI & MAVLink Console";
};

}  // namespace aeroforge::boards::stm32h743
