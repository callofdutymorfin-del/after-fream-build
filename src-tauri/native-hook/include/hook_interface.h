#pragma once

#include <cstdint>

#ifdef _WIN32
  #ifdef AF_HOOK_EXPORTS
    #define AF_HOOK_API __declspec(dllexport)
  #else
    #define AF_HOOK_API __declspec(dllimport)
  #endif
#else
  #define AF_HOOK_API
#endif

extern "C" {

enum AfHookStatus : int32_t {
    AF_HOOK_OK = 0,
    AF_HOOK_ERR_UNSUPPORTED_API = 1,
    AF_HOOK_ERR_ANTICHEAT_BLOCKED = 2,
    AF_HOOK_ERR_INVALID_TARGET = 3,
    AF_HOOK_ERR_INIT_FAILED = 4,
};

enum AfGraphicsApi : int32_t {
    AF_API_UNKNOWN = 0,
    AF_API_DX11 = 1,
    AF_API_DX12 = 2,
    AF_API_VULKAN = 3,
    AF_API_OPENGL = 4,
};

struct AfBackbufferFrameHeader {
    uint32_t width;
    uint32_t height;
    uint32_t dxgi_format;
    uint32_t api;
    uint64_t timestamp_qpc;
    uint64_t shared_handle;
};

AF_HOOK_API AfHookStatus af_hook_attach(uintptr_t target_hwnd, AfGraphicsApi api_hint);
AF_HOOK_API void af_hook_detach();
AF_HOOK_API AfHookStatus af_hook_query_last_frame(AfBackbufferFrameHeader* out_header);

} // extern "C"
