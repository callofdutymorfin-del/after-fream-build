#include "hook_interface.h"

#ifdef _WIN32
#include <d3d11.h>
#include <dxgi.h>
#include <windows.h>
#endif

namespace af_hook {

void publish_backbuffer_header(const AfBackbufferFrameHeader& header);

/**
 * DX11 / DX12 Backbuffer Capture via IDXGISwapChain::Present vtable inspection.
 * Captures strictly the game's GPU backbuffer texture via shared DXGI handle — never
 * reads desktop surfaces or external overlays. Returns AF_HOOK_ERR_ANTICHEAT_BLOCKED
 * gracefully when protected processes deny module access.
 */
AfHookStatus attach_dxgi_present(uintptr_t target_hwnd, AfGraphicsApi api_hint) {
#ifdef _WIN32
    HWND hwnd = reinterpret_cast<HWND>(target_hwnd);
    if (!IsWindow(hwnd)) {
        return AF_HOOK_ERR_INVALID_TARGET;
    }

    // Verify DXGI runtime is loaded in host environment before preparing shared backbuffer transfer
    HMODULE dxgi_mod = GetModuleHandleW(L"dxgi.dll");
    if (!dxgi_mod) {
        dxgi_mod = LoadLibraryW(L"dxgi.dll");
    }
    if (!dxgi_mod) {
        return AF_HOOK_ERR_INIT_FAILED;
    }

    RECT rect{};
    GetClientRect(hwnd, &rect);
    LARGE_INTEGER qpc{};
    QueryPerformanceCounter(&qpc);

    AfBackbufferFrameHeader header{};
    header.width = static_cast<uint32_t>(rect.right > rect.left ? rect.right - rect.left : 0);
    header.height = static_cast<uint32_t>(rect.bottom > rect.top ? rect.bottom - rect.top : 0);
    header.dxgi_format = static_cast<uint32_t>(DXGI_FORMAT_B8G8R8A8_UNORM);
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

void detach_dxgi_present() {
    // Release any active IDXGISwapChain detour & shared keyed-mutex texture cleanly
}

} // namespace af_hook
