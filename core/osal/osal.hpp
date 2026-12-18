#pragma once
#include <cstdint>
#include <string>
#include <vector>
#include <functional>

namespace aeroforge::osal {

enum class TargetOS : uint8_t {
    NUTTX = 0,       // PX4 POSIX RTOS (uORB, px4_task_spawn)
    CHIBIOS = 1,     // ArduPilot deterministic hard-RT (chThdCreateStatic)
    ZEPHYR = 2,      // Linux Foundation RTOS (Devicetree + Kconfig + MPU)
    FREERTOS = 3,    // Lightweight preemptive kernel (xTaskCreateStatic)
    RT_THREAD = 4,   // FMT-Firmware / Chinese UAV ecosystem (rt_thread_init)
    BAREMETAL = 5,   // Betaflight/INAV DMA-ISR Superloop (zero OS overhead)
    RUST_EMBASSY = 6,// Memory-safe async/interrupt Embedded Rust (Embassy/RTIC)
    LINUX_RT = 7     // PREEMPT_RT Linux (SCHED_FIFO on SBC/Companion-integrated FC)
};

struct OSProfile {
    TargetOS id;
    const char* name;
    const char* scheduler_model;
    uint32_t flash_overhead_kb;
    uint32_t ram_overhead_kb;
    float worst_case_jitter_us;
    bool supports_mpu_isolation;
    bool posix_compliant;
    const char* config_file;
};

inline const OSProfile& get_os_profile(TargetOS os) {
    static const OSProfile kProfiles[] = {
        {TargetOS::NUTTX,       "Apache NuttX",       "POSIX Preemptive + uORB",     180, 64, 18.0f, true,  true,  "boards/nuttx_defconfig"},
        {TargetOS::CHIBIOS,     "ChibiOS/RT",         "Hard-RT Static Priority",      42, 16,  4.5f, true,  false, "boards/hwdef.dat"},
        {TargetOS::ZEPHYR,      "Zephyr RTOS",        "Devicetree + Kconfig + MPU",   96, 36,  9.5f, true,  true,  "boards/prj.conf + .dts"},
        {TargetOS::FREERTOS,    "FreeRTOS",           "Minimal Preemptive Kernel",    24, 12,  7.0f, false, false, "FreeRTOSConfig.h"},
        {TargetOS::RT_THREAD,   "RT-Thread",          "Object-Oriented RTOS + FinSH", 68, 28,  8.5f, true,  true,  "rtconfig.h"},
        {TargetOS::BAREMETAL,   "Bare-Metal DMA-ISR", "8kHz-32kHz Lock-Free Loop",     6,  4,  1.2f, false, false, "target_timers.h"},
        {TargetOS::RUST_EMBASSY,"Rust Embassy/RTIC",  "Zero-Cost Async / SRP",        38, 14,  2.8f, true,  false, "Cargo.toml + memory.x"},
        {TargetOS::LINUX_RT,    "PREEMPT_RT Linux",   "SCHED_FIFO + CPU Isolation", 4096, 512, 45.0f, true, true,  "systemd/aeroforge.service"}
    };
    return kProfiles[static_cast<uint8_t>(os)];
}

enum class TaskPriority : uint8_t {
    IDLE = 0,
    TELEMETRY = 1,
    LOGGING = 2,
    MISSION = 3,
    ESTIMATOR = 4,
    RATE_CONTROL = 5,
    SAFETY_ISR = 6
};

struct TaskSpec {
    std::string name;
    TaskPriority priority;
    uint32_t stack_bytes;
    uint32_t rate_hz;
    uint32_t cpu_core;
};

class SchedulerRegistry {
public:
    explicit SchedulerRegistry(TargetOS os) : os_(os) {}

    void register_task(const TaskSpec& spec) {
        tasks_.push_back(spec);
    }

    uint32_t total_stack_bytes() const {
        uint32_t sum = 0;
        for (const auto& t : tasks_) sum += t.stack_bytes;
        return sum;
    }

    bool validate_stack_budget(uint32_t available_ram_kb) const {
        const auto& prof = get_os_profile(os_);
        uint32_t used_kb = prof.ram_overhead_kb + (total_stack_bytes() + 1023) / 1024;
        return used_kb <= available_ram_kb;
    }

    TargetOS target_os() const { return os_; }
    const std::vector<TaskSpec>& tasks() const { return tasks_; }

private:
    TargetOS os_;
    std::vector<TaskSpec> tasks_;
};

} // namespace aeroforge::osal
