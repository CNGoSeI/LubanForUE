@echo off
setlocal enabledelayedexpansion
:: 强制使用 UTF-8 编码
chcp 65001 >nul 2>&1

echo ==============================
echo      Luban 配置生成工具
echo ==============================
REM ts cpp bin 带参起动可单独生成对应文件

REM --- 基础路径配置 ---
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

set "WORKSPACE=%SCRIPT_DIR%"
set "LUBAN_DLL=%WORKSPACE%\Luban\Luban.dll"
set "CONF_ROOT=%WORKSPACE%\..\DataTables"
set "UNREAL_ROOT=..\UeLubanTs"
set "MODULE_NAME=UeLubanTs"
set "BIN_OUT=%UNREAL_ROOT%\Content\Data\LubanOutBin"
set "TS_OUT=%UNREAL_ROOT%\TypeScript\LubanTS\Gen"
set "CPP_TMP=%WORKSPACE%\outputCode\Cpp"
set "UE_PUB=%UNREAL_ROOT%\Source\%MODULE_NAME%\Public\Luban\Gen"
set "UE_PRI=%UNREAL_ROOT%\Source\%MODULE_NAME%\Private\Luban\Gen"

REM --- 初始化标记 ---
set "GEN_BIN=0"
set "GEN_CPP=0"
set "GEN_TS=0"

REM --- 参数解析 ---
if "%~1"=="" (
    echo [提示] 未指定参数，将生成全部内容
    set "GEN_BIN=1"
    set "GEN_CPP=1"
    set "GEN_TS=1"
    goto :START_GEN
)

:PARAM_PARSE
if "%~1"=="" goto :START_GEN
set "ARG=%~1"
if /i "!ARG!"=="bin" (
    set "GEN_BIN=1"
    echo [确认] 准备生成二进制数据
) else if /i "!ARG!"=="cpp" (
    set "GEN_CPP=1"
    echo [确认] 准备生成 C++ 代码
) else if /i "!ARG!"=="ts" (
    set "GEN_TS=1"
    echo [确认] 准备生成 TypeScript 代码
) else (
    echo [警告] 忽略未知参数: !ARG!
)
shift
goto :PARAM_PARSE

:START_GEN
echo.
echo [当前工作路径]: %WORKSPACE%
echo ============================================

REM --- 环境预检 ---
if not exist "%LUBAN_DLL%" (
    echo [错误] 找不到 Luban.dll，路径: %LUBAN_DLL%
    pause & exit /b 1
)

REM 1. 执行二进制生成
if "!GEN_BIN!"=="1" (
    echo [1/3] 正在生成二进制数据...
    if not exist "!BIN_OUT!" mkdir "!BIN_OUT!" 2>nul
    dotnet "%LUBAN_DLL%" -t all -d bin --conf "%CONF_ROOT%\luban.conf" -x codeStyle=none -x bin.outputDataDir="!BIN_OUT!"
    if errorlevel 1 (echo [错误] 二进制生成失败 & pause & exit /b 1)
)

REM 2. 执行 C++ 生成
if "!GEN_CPP!"=="1" (
    echo [2/3] 正在生成 C++ 代码...
    if not exist "!CPP_TMP!" mkdir "!CPP_TMP!" 2>nul
    
    dotnet "%LUBAN_DLL%" -t all -c cpp-sharedptr-bin --conf "%CONF_ROOT%\luban.conf" -x codeStyle=none -x cpp-sharedptr-bin.outputCodeDir="!CPP_TMP!" -x cpp-sharedptr.fileEncoding=utf-8
    
    if errorlevel 1 (
        echo [错误] C++ 代码生成失败
        pause & exit /b 1
    )

    echo [同步] 正在同步 C++ 文件至 UE 项目...

    :: 直接调用 xcopy
    call :SyncFiles "!CPP_TMP!" "!UE_PUB!" "*.h"
    call :SyncFiles "!CPP_TMP!" "!UE_PRI!" "*.cpp"
    echo [完成] C++ 代码同步完毕
)

REM 3. 执行 TypeScript 生成
if "!GEN_TS!"=="1" (
    echo [3/3] 正在生成 TypeScript 代码...
    if not exist "!TS_OUT!" mkdir "!TS_OUT!" 2>nul
    dotnet "%LUBAN_DLL%" -t all -c typescript-bin --conf "%CONF_ROOT%\luban.conf" -x codeStyle=none -x typescript-bin.outputCodeDir="!TS_OUT!"
    if errorlevel 1 (echo [错误] TS 生成失败 & pause & exit /b 1)
)

echo.
echo ============================================
echo 所有任务执行完毕！
echo ============================================
pause
exit /b 0

:: --- 同步子函数：利用 xcopy 稳健处理目录同步 ---
:SyncFiles
set "SRC_DIR=%~1"
set "DST_DIR=%~2"
set "FILTER=%~3"

if not exist "%SRC_DIR%" exit /b
:: /S 复制目录和子目录 /Y 覆盖不提示 /I 如果目标不存在且复制多个文件，假定目标为目录
xcopy "%SRC_DIR%\%FILTER%" "%DST_DIR%\" /S /Y /I >nul 2>&1
goto :eof