#pragma once
#include <string>
#include <vector>
#include <unordered_map>

namespace aeroforge::osal {

struct PeripheralBinding {
    std::string peripheral;   // e.g., "IMU1_ICM42688P", "MOTOR1_DSHOT600"
    std::string pin;          // e.g., "PA5", "PE9"
    std::string bus_or_timer; // e.g., "SPI1", "TIM1_CH1", "UART4"
    std::string dma_stream;   // e.g., "DMA1_Stream0", "NONE"
    bool high_rate_critical;  // True for IMU / DShot
};

struct PinmuxDiagnostic {
    std::string severity; // "ERROR" or "WARNING"
    std::string code;
    std::string message;
};

class PinmuxValidator {
public:
    static std::vector<PinmuxDiagnostic> validate(const std::vector<PeripheralBinding>& bindings) {
        std::vector<PinmuxDiagnostic> diags;
        std::unordered_map<std::string, std::string> pin_owner;
        std::unordered_map<std::string, std::string> dma_owner;
        std::unordered_map<std::string, std::vector<PeripheralBinding>> bus_users;

        for (const auto& b : bindings) {
            if (!b.pin.empty() && b.pin != "NONE") {
                if (pin_owner.count(b.pin)) {
                    diags.push_back({"ERROR", "PIN_COLLISION",
                        "Pin " + b.pin + " double-assigned to " + pin_owner[b.pin] + " and " + b.peripheral});
                } else {
                    pin_owner[b.pin] = b.peripheral;
                }
            }
            if (!b.dma_stream.empty() && b.dma_stream != "NONE") {
                if (dma_owner.count(b.dma_stream)) {
                    diags.push_back({"ERROR", "DMA_COLLISION",
                        "DMA " + b.dma_stream + " conflict between " + dma_owner[b.dma_stream] + " and " + b.peripheral});
                } else {
                    dma_owner[b.dma_stream] = b.peripheral;
                }
            }
            if (!b.bus_or_timer.empty()) {
                bus_users[b.bus_or_timer].push_back(b);
            }
        }

        // Check SPI bus contention for high-rate critical IMU
        for (const auto& [bus, users] : bus_users) {
            if (bus.rfind("SPI", 0) == 0 && users.size() > 1) {
                bool has_critical = false;
                for (const auto& u : users) if (u.high_rate_critical) has_critical = true;
                if (has_critical) {
                    diags.push_back({"WARNING", "SPI_BUS_CONTENTION",
                        bus + " shares a high-rate IMU with other peripherals (" +
                        std::to_string(users.size()) + " devices). Isolate primary IMU on dedicated SPI bus."});
                }
            }
        }
        return diags;
    }
};

} // namespace aeroforge::osal
