cmake_minimum_required(VERSION 3.22.1)
project(karaokelink LANGUAGES C CXX)
find_package(oboe REQUIRED CONFIG)
# libopus (third_party/opus, a submodule pinned to v1.5.2): the Opus transport (OpusTransport.h).
# Static, no programs or tests, no DNN features; its CMake picks the NEON code paths for ARM.
set(OPUS_BUILD_SHARED_LIBRARY OFF CACHE BOOL "" FORCE)
set(OPUS_BUILD_TESTING OFF CACHE BOOL "" FORCE)
set(OPUS_BUILD_PROGRAMS OFF CACHE BOOL "" FORCE)
set(OPUS_INSTALL_PKG_CONFIG_MODULE OFF CACHE BOOL "" FORCE)
set(OPUS_INSTALL_CMAKE_CONFIG_MODULE OFF CACHE BOOL "" FORCE)
add_subdirectory(${CMAKE_CURRENT_SOURCE_DIR}/../../../../third_party/opus ${CMAKE_CURRENT_BINARY_DIR}/opus EXCLUDE_FROM_ALL)
# Monocypher 4.0.2 (third_party/monocypher, vendored, CC0 / BSD-2-Clause): X25519, BLAKE2b and
# XChaCha20-Poly1305 for the encrypted audio (PacketCrypto.h, 0.9.1). Always optimized: it runs per packet.
add_library(monocypher STATIC ${CMAKE_CURRENT_SOURCE_DIR}/../../../../third_party/monocypher/monocypher.c)
target_include_directories(monocypher PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/../../../../third_party/monocypher)
target_compile_options(monocypher PRIVATE -O2)
add_library(karaokelink SHARED Engine.cpp)
target_compile_features(karaokelink PRIVATE cxx_std_17)
target_compile_options(karaokelink PRIVATE -Wall -Wextra -Werror=return-type)
target_link_options(karaokelink PRIVATE -Wl,-z,max-page-size=16384)
target_link_libraries(karaokelink PRIVATE oboe::oboe opus monocypher android log)
