"""Minimal Windows CUDA driver and NVRTC binding. No CPU training fallback."""
import ctypes as ct
import os
from pathlib import Path
import numpy as np
import nvidia.cuda_nvrtc as nv

ptr, integer = ct.c_void_p, ct.c_int
ref = ct.byref
folder = Path(next(iter(nv.__path__))) / "bin"
dll_dir = os.add_dll_directory(str(folder))
builtins = ct.WinDLL(str(folder / "nvrtc-builtins64_129.dll"))
compiler = ct.WinDLL(str(folder / "nvrtc64_120_0.dll"))
driver = ct.WinDLL("nvcuda.dll")


def call(fn, *args):
    rc = fn(*args)
    if rc:
        raise RuntimeError(f"{fn.__name__} error {rc}")


def init(source):
    call(driver.cuInit, 0)
    context, device = ptr(), integer()
    call(driver.cuDeviceGet, ref(device), 0)
    call(driver.cuDevicePrimaryCtxRetain, ref(context), device)
    call(driver.cuCtxSetCurrent, context)
    name = ct.create_string_buffer(128)
    call(driver.cuDeviceGetName, name, 128, device)
    print("Training on", name.value.decode(), flush=True)
    program = ptr()
    call(compiler.nvrtcCreateProgram, ref(program), source.encode(), b"train.cu", 0, None, None)
    args = (ct.c_char_p * 2)(b"--gpu-architecture=compute_89", b"--use_fast_math")
    size = ct.c_size_t()
    if compiler.nvrtcCompileProgram(program, 2, args):
        call(compiler.nvrtcGetProgramLogSize, program, ref(size))
        log = ct.create_string_buffer(size.value)
        call(compiler.nvrtcGetProgramLog, program, log)
        raise RuntimeError(log.value.decode())
    call(compiler.nvrtcGetPTXSize, program, ref(size))
    ptx = ct.create_string_buffer(size.value)
    call(compiler.nvrtcGetPTX, program, ptx)
    call(compiler.nvrtcDestroyProgram, ref(program))
    module = ptr()
    call(driver.cuModuleLoadData, ref(module), ptx)
    return module


def upload(arr, target=None):
    assert arr.flags.c_contiguous
    if target is None:
        target = ptr()
        call(driver.cuMemAlloc_v2, ref(target), ct.c_size_t(arr.nbytes))
    call(driver.cuMemcpyHtoD_v2, target, ptr(arr.ctypes.data), ct.c_size_t(arr.nbytes))
    return target


def read(device, length):
    dest = np.empty(length, np.float32)
    call(driver.cuMemcpyDtoH_v2, ptr(dest.ctypes.data), device, ct.c_size_t(dest.nbytes))
    return dest


def kernel(module, name):
    fn = ptr()
    call(driver.cuModuleGetFunction, ref(fn), module, name.encode())

    def launch(grid, block, *args):
        values = [x if isinstance(x, ptr) else integer(x) if isinstance(x, int)
                  else ct.c_float(x) for x in args]
        params = (ptr * len(values))(*(ct.addressof(x) for x in values))
        call(driver.cuLaunchKernel, fn, grid, 1, 1, block, 1, 1, 0, None, params, None)
    return launch
