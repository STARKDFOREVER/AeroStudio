cmake_minimum_required(VERSION 3.16)
project(AeroForgeFC VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

option(AEROFORGE_BUILD_STM32 "Configure cross-compilation flags for STM32H743" OFF)

add_library(aeroforge_core INTERFACE)
target_include_directories(aeroforge_core INTERFACE ${CMAKE_CURRENT_SOURCE_DIR})

if(NOT AEROFORGE_BUILD_STM32)
    add_executable(aeroforge_cli apps/aeroforge_cli.cpp)
    target_link_libraries(aeroforge_cli PRIVATE aeroforge_core m)
    target_compile_options(aeroforge_cli PRIVATE -Wall -Wextra -O2)
endif()
