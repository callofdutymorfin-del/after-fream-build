#include "hook_interface.h"

#include <atomic>

#ifdef _WIN32
#include <windows.h>
#endif

namespace af_hook {

AfHookStatus attach_dxgi_present(uintptr_t target_hwnd, AfGraphicsApi api_hint);
void detach_dxgi_present();
AfHookStatus attach_vulkan_or_gl(uintptr_t target_hwnd, AfGraphicsApi api_hint);
void detach_vulkan_or_gl();

static std::atomic<AfGraphicsApi> g_active_api{AF_API_UNKNOWN};
static AfBackbufferFrameHeader g_last_frame{};

void publish_backbuffer_header(const AfBackbufferFrameHeader& header) {
    g_last_frame = header;
}

} // namespace af_hook

extern "C" {

AF_HOOK_API AfHookStatus af_hook_attach(uintptr_t target_hwnd, AfGraphicsApi api_hint) {
    if (target_hwnd == 0) {
        return AF_HOOK_ERR_INVALID_TARGET;
    }

    AfHookStatus status = AF_HOOK_ERR_UNSUPPORTED_API;
    if (api_hint == AF_API_DX11 || api_hint == AF_API_DX12) {
        status = af_hook::attach_dxgi_present(target_hwnd, api_hint);
    } else if (api_hint == AF_API_VULKAN || api_hint == AF_API_OPENGL) {
        status = af_hook::attach_vulkan_or_gl(target_hwnd, api_hint);
    }

    if (status == AF_HOOK_OK) {
        af_hook::g_active_api.store(api_hint, std::memory_order_release);
    }
    return status;
}

AF_HOOK_API void af_hook_detach() {
    af_hook::detach_dxgi_present();
    af_hook::detach_vulkan_or_gl();
    af_hook::g_active_api.store(AF_API_UNKNOWN, std::memory_order_release);
}

AF_HOOK_API AfHookStatus af_hook_query_last_frame(AfBackbufferFrameHeader* out_header) {
    if (!out_header) {
        return AF_HOOK_ERR_INVALID_TARGET;
    }
    if (af_hook::g_active_api.load(std::memory_order_acquire) == AF_API_UNKNOWN) {
        return AF_HOOK_ERR_INIT_FAILED;
    }
    *out_header = af_hook::g_last_frame;
    return AF_HOOK_OK;
}

} // extern "C"

#ifdef _WIN32
BOOL APIENTRY DllMain(HMODULE /*hModule*/, DWORD ul_reason_for_call, LPVOID /*lpReserved*/) {
    if (ul_reason_for_call == DLL_PROCESS_DETACH) {
        af_hook_detach();
    }
    return TRUE;
}
#endif
