#pragma once
#include <cstdint>
#include <string>
#include <vector>

namespace aeroforge::hw {

struct McuSpec {
    const char* id;
    const char* name;
    const char* arch;
    uint32_t mhz;
    uint32_t flash_kb;
    uint32_t ram_kb;
    uint8_t uarts;
    bool fdcan;
    bool safety_lockstep;
};

inline const std::vector<McuSpec>& get_mcu_catalog() {
    static const std::vector<McuSpec> kMcus = {
        {"stm32h743", "STM32H743VI", "Cortex-M7",         480, 2048, 1024, 8, true,  false},
        {"stm32h753", "STM32H753II", "Cortex-M7+Crypto",  480, 2048, 1024, 8, true,  false},
        {"stm32h757", "STM32H757XI", "Dual M7+M4",        480, 2048, 1024, 8, true,  false},
        {"stm32f765", "STM32F765VI", "Cortex-M7",         216, 2048,  512, 8, false, false},
        {"stm32f405", "STM32F405RG", "Cortex-M4F",        168, 1024,  192, 6, false, false},
        {"stm32g474", "STM32G474RE", "Cortex-M4+CORDIC",  170,  512,  128, 5, true,  false},
        {"at32f435",  "AT32F435CG",  "Cortex-M4F (AT32)", 288, 1024,  384, 8, false, false},
        {"gd32h759",  "GD32H759IM",  "Cortex-M7 (GD32)",  600, 3840, 1024, 8, true,  false},
        {"imxrt1062", "i.MX RT1062", "Cortex-M7 (NXP)",   600, 8192, 1024, 8, true,  false},
        {"s32k344",   "NXP S32K344", "M7 Lockstep ASIL-D",160, 4096,  512, 8, true,  true },
        {"rp2350",    "RP2350",      "Dual M33/RISC-V",   150, 4096,  520, 2, false, false},
        {"esp32s3",   "ESP32-S3",    "Dual LX7+WiFi",     240, 8192,  512, 3, false, false},
        {"qrb5165",   "QRB5165 VOXL2","Hexagon DSP+ARM", 3091,65536,8192, 6, true,  false},
        {"pc_sitl",   "PC SITL Host","x86_64/ARM64",     4200,65536,16384,16,true,  false}
    };
    return kMcus;
}

struct SensorSpec {
    const char* id;
    const char* category; // IMU, BARO, MAG, GNSS, OPTFLOW_LIDAR, AIRSPEED
    const char* name;
    const char* bus;      // SPI, I2C, UART, CAN, ETH
    uint32_t max_hz;
    float unit_cost_usd;
};

inline const std::vector<SensorSpec>& get_sensor_catalog() {
    static const std::vector<SensorSpec> kSensors = {
        {"icm45686", "IMU",  "TDK ICM-45686 (BalancedGyro ±32g)", "SPI",  6400,  4.8f},
        {"icm42688", "IMU",  "TDK ICM-42688-P (Low-Noise)",       "SPI",  8000,  3.2f},
        {"bmi088",   "IMU",  "Bosch BMI088 (Anti-Vibration)",     "SPI",  2000,  4.5f},
        {"adis16470","IMU",  "ADI ADIS16470 (Tactical ±40g)",     "SPI",  2000, 290.0f},
        {"ism330",   "IMU",  "ST ISM330DHCX (Industrial MLC)",    "SPI",  6660,  5.5f},
        {"icp20100", "BARO", "TDK ICP-20100 (±0.5 Pa)",           "I2C",   120,  2.1f},
        {"ms5611",   "BARO", "TE MS5611 (High-Res 24-bit)",       "SPI",   100,  6.5f},
        {"bmp390",   "BARO", "Bosch BMP390",                      "I2C",   200,  2.4f},
        {"rm3100",   "MAG",  "PNI RM3100 (Magneto-Inductive)",    "SPI",   400, 18.0f},
        {"ist8310",  "MAG",  "iSentek IST8310",                   "I2C",   200,  1.2f},
        {"mmc5983",  "MAG",  "MEMSIC MMC5983MA (18-bit)",         "SPI",  1000,  2.8f},
        {"ublox_f9p","GNSS", "u-blox ZED-F9P (RTK cm-level)",     "UART",   20, 185.0f},
        {"um982",    "GNSS", "Unicore UM982 (Dual-Ant Heading)",  "UART",   20, 145.0f},
        {"mosaic_x5","GNSS", "Septentrio Mosaic-X5 (Anti-Jam)",   "UART",  100, 420.0f},
        {"m10q",     "GNSS", "u-blox M10Q (25Hz Low-Power)",      "UART",   25,  18.0f},
        {"paa3905",  "LIDAR","PixArt PAA3905 Optical Flow",       "SPI",   120,  9.5f},
        {"tfmini",   "LIDAR","Benewake TF-Mini-S / LW20C LiDAR",  "UART",  100, 38.0f},
        {"mid360",   "LIDAR","Livox Mid-360 3D LiDAR",            "ETH",    10, 749.0f},
        {"d435i",    "LIDAR","Intel RealSense D435i (VIO/Depth)", "USB3",   90, 329.0f},
        {"ms4525do", "AIR",  "MS4525DO Differential Airspeed",    "I2C",   100, 34.0f},
        {"nra24",    "LIDAR","Nanoradar NRA24 24GHz mmWave",      "CAN",    50, 115.0f}
    };
    return kSensors;
}

} // namespace aeroforge::hw
