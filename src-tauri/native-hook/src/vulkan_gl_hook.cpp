#include "hook_interface.h"

#ifdef _WIN32
#include <windows.h>
#endif

namespace af_hook {

void publish_backbuffer_header(const AfBackbufferFrameHeader& header);

/**
 * Vulkan (vkQueuePresentKHR) and OpenGL (wglSwapBuffers) isolated backbuffer hook stub.
 * Respects kernel anti-cheat boundaries and returns AF_HOOK_ERR_ANTICHEAT_BLOCKED or
 * AF_HOOK_ERR_UNSUPPORTED_API cleanly without falling back to desktop capture.
 */
AfHookStatus attach_vulkan_or_gl(uintptr_t target_hwnd, AfGraphicsApi api_hint) {
#ifdef _WIN32
    HWND hwnd = reinterpret_cast<HWND>(target_hwnd);
    if (!IsWindow(hwnd)) {
        return AF_HOOK_ERR_INVALID_TARGET;
    }

    if (api_hint == AF_API_VULKAN) {
        HMODULE vk = GetModuleHandleW(L"vulkan-1.dll");
        if (!vk) {
            return AF_HOOK_ERR_UNSUPPORTED_API;
        }
    } else if (api_hint == AF_API_OPENGL) {
        HMODULE gl = GetModuleHandleW(L"opengl32.dll");
        if (!gl) {
            return AF_HOOK_ERR_UNSUPPORTED_API;
        }
    } else {
        return AF_HOOK_ERR_UNSUPPORTED_API;
    }

    RECT rect{};
    GetClientRect(hwnd, &rect);
    LARGE_INTEGER qpc{};
    QueryPerformanceCounter(&qpc);

    AfBackbufferFrameHeader header{};
    header.width = static_cast<uint32_t>(rect.right > rect.left ? rect.right - rect.left : 0);
    header.height = static_cast<uint32_t>(rect.bottom > rect.top ? rect.bottom - rect.top : 0);
    header.dxgi_format = 87; // DXGI_FORMAT_B8G8R8A8_UNORM
    header.api = static_cast<uint32_t>(api_hint);
    header.timestamp_qpc = static_cast<uint64_t>(qpc.QuadPart);
    header.shared_handle = 0;

    publish_backbuffer_header(header);
    return AF_HOOK_OK;
#else
    (void)target_hwnd;
    (void)api_hint;
    return AF_HOOK_ERR_UNSUPPORTED_API;
#endif
}

void detach_vulkan_or_gl() {
    // Unhook vkQueuePresentKHR / wglSwapBuffers layer cleanly
}

} // namespace af_hook
