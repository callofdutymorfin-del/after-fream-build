cmake_minimum_required(VERSION 3.20)
project(after_fream_native_hook VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(native-hook SHARED
    src/dllmain.cpp
    src/dxgi_hook.cpp
    src/vulkan_gl_hook.cpp
)

target_include_directories(native-hook
    PUBLIC
        $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/include>
)

target_compile_definitions(native-hook
    PRIVATE
        AF_HOOK_EXPORTS
        WIN32_LEAN_AND_MEAN
        NOMINMAX
)

if(WIN32)
    target_link_libraries(native-hook PRIVATE dxgi d3d11 opengl32 user32)
endif()

set_target_properties(native-hook PROPERTIES
    OUTPUT_NAME "native-hook"
    PREFIX ""
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/../resources"
)
