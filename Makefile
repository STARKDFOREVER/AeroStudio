CXX ?= g++
CXXFLAGS ?= -std=c++20 -O2 -Wall -Wextra -I.
TARGET := build/aeroforge_cli

.PHONY: all clean test

all: $(TARGET)

$(TARGET): apps/aeroforge_cli.cpp core/math/vec_quat.hpp core/bus/topic_bus.hpp core/hal/hal_interfaces.hpp core/filters/filters.hpp core/estimators/estimators.hpp core/controllers/controllers.hpp core/comms/comms_stack.hpp sim/physics_6dof.hpp boards/stm32h743/board_stm32h743.hpp
	@mkdir -p build
	$(CXX) $(CXXFLAGS) apps/aeroforge_cli.cpp -o $(TARGET) -lm

test: $(TARGET)
	./$(TARGET) --mode comm-test
	./$(TARGET) --mode safety-test
	$(CXX) $(CXXFLAGS) tests/aero_and_logger_test.cpp -o build/aero_test -lm && ./build/aero_test
	g++ -std=c++20 -O2 -Wall -Wextra -I. tests/osal_pinmux_test.cpp -o build/osal_pinmux_test -lm && ./build/osal_pinmux_test
	./$(TARGET) --mode benchmark

clean:
	rm -rf build *.csv

$(BUILD)/osal_pinmux_test: tests/osal_pinmux_test.cpp core/osal/osal.hpp core/osal/pinmux_validator.hpp
	@mkdir -p $(BUILD)
	$(CXX) $(CXXFLAGS) tests/osal_pinmux_test.cpp -o $@
