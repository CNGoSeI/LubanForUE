
# UE使用Luban进行表格配置

UE自带DataTable使用存在不方便的地方，仅支持CSV、导入导出麻烦、手动定义结构体...。
而在真实项目中，策划一般使用excel配表(多sheet)，提交之后将会有命令行自动导入表，然后编译打包项目，形成一个方便的流水线。
本示例就是在UE的引擎环境下，使用Luban作为导表工具，进行数据配置读取，支持 **C++** 和 **PuerTS** 的表格读取

## 开发工具

本文档主要讲述工具的配合使用，具体使用和搭建环境可以看文档和教学，仅重点讲述示例项目

- [**PuerTS**](https://puerts.github.io/): 鹅厂为 Unity/Unreal/Dotnet 开发的脚本语言环境
  - 静态类型检查有助于编写更健壮，可维护性更好的程序
  - Ts(编译为Js)的库也非常庞大
  - 热更和编写后热重载
- [**Luban**](https://www.datable.cn/docs/intro): 代码哲学专为为满足从小型到超大型游戏项目的简单到复杂的游戏配置工作流需求
  - 支持主流的语言，可以生成多种导出格式，具有良好的跨平台能力
  - 完备的类型系统。不仅能表达常见的规范行列表，由于支持OOP类型继承，能灵活优雅表达行为树、技能、剧情、副本之类复杂GamePlay数据
  - ......

## 项目内容

项目环境为 **UE_5.6** + **PuerTS_v1.0.9** + **Luban_4.x**

项目一些操作已经是完成状态，会上传。需要 运行Luban脚本 + 设置V8库(\UeLubanTs\Plugins\Puerts\ThirdParty\v8_9.4.146.24)+ 编译(Cpp+TS) 

**项目方案是 CPP 和 TS 各自构建自己的读表实例，由CPP中的 GameInstance 读取二进制文件缓存，然后 C++ 和 TS 进行加载** 这样做可以在表格结构动了的情况下，先 ***只生成TS和二进制进行测试使用，之后再生成CPP读表文件进行编译***

Luban原本的TS读取二进制的文件(ByteBuff.ts)依赖的nodejs环境，但 PuerTS 不一定要在node下运行，因此*修改了部分内容让其不依赖node环境可以运行*

### 1. UE项目设置

新建一个UE的C++项目 *(示例工程根目录为 UeLubanTs/ )* ，将PuerTS的环境设置好。

#### 1.1 编辑器项目设置

添加蓝色框中的两个目录，一个是 Puerts 编译的 Js 脚本文件，另一个是 Luban 导出的二进制文件目录 **(Luban的导出目录是生成设置的，也就是说可以自己定义)** ![alt text](MDFile/image.png)

#### 1.2 项目额外包含路径设置

打开项目的编译文件 **(本示例就是 UeLubanTs.Build.cs )** 添加额外包含目录，***这个目录 Luban生成脚本也可以自己写***，但是鲁班生成的 读表CPP 包含头文件是**不带路径**的，因此需 **添加读表CPP所需的头文件目录**

``` C#
public class UeLubanTs : ModuleRules
{
 public UeLubanTs(ReadOnlyTargetRules Target) : base(Target)
 {
  PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
 
  PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput", "JsEnv","Puerts", });//也添加TS

        // 添加Luban包含路径
        PublicIncludePaths.Add(Path.Combine(ModuleDirectory, "Public/Luban"));
        PublicIncludePaths.Add(Path.Combine(ModuleDirectory, "Public/Luban/Gen"));//！！！Luban生成目标目录会被清空，因此专门放置到此，这个在脚本中也能配置

        PrivateDependencyModuleNames.AddRange(new string[] {  });
 }
}
```

#### 1.3 拷贝CPP读表文件

在 *\LubanTool\CodeDepend\Cpp* 文件夹下，将对应的头文件和源文件拷贝到 **项目游戏代码目录(比如 .\UeLubanTs\Source\UeLubanTs )** 的 Public 和 Private 中的 Luban 下，这些是固定不变的代码，不受生成影响

UE通过这两个文件夹区分头文件和文件是否给其他模块使用，虽然 Luban 本身将生成头文件和源文件，但是项目脚本中进行了分类拷贝

至此，UE CPP的项目设置就完了，看看CPP中的关键代码部分，使用了*UE的API*加载所有文件到TMap中，然后先给CPP实例读取

``` CPP

   // 自动遍历文件夹下所有 .bytes
   TArray<FString> FoundFiles;
   PlatformFile.FindFiles(FoundFiles, *FullDataPath, TEXT(".bytes"));

   for (const FString& FilePath : FoundFiles)
   {
    FString FileName = FPaths::GetBaseFilename(FilePath);
    TArray<uint8> Data;
    if (FFileHelper::LoadFileToArray(Data, *FilePath))
    {
     LubanByteCache.Add(FileName, MoveTemp(Data));
    }
   }

   //初始化 C++ 侧的 Tables
   auto NativeLoader = [this](::luban::ByteBuf& buf, const std::string& s) -> bool
    {
     FString Key = UTF8_TO_TCHAR(s.c_str());
     if (TArray<uint8>* Data = LubanByteCache.Find(Key))
     {
      buf.clear();
      buf.appendBuffer(reinterpret_cast<const char*>(Data->GetData()), Data->Num());
      return true;
     }
     return false;
    };
```

---

### 2.Luban工具

在 *LubanTool* 文件夹结构如下

- CodeDepend (运行依赖的文件在这个目录)
  - Cpp
  - TS
- Luban (鲁班的运行库文件)
- outputCode (下面其实仅有CPP目录，存放CPP生成的类，然后从中获取，拷贝到UE项目模块)
- GenLuban.bat (运行生成 Luban 文件的命令工具)

#### 2.1 GenLuban.bat

该命令行工具基于 Luban 的生成命令示意进行扩充，支持同时生成 CPP、TS、Bin的文件

```bat
GenLuban.bat #这个运行所有步骤
GenLuban.bat bin #运行生成表格二进制文件
GenLuban.bat cpp #运行生成Cpp的读表类到当前文件夹下的指定目录，并将头文件和源文件分别拷贝到项目目录
GenLuban.bat ts #运行生成TS的读表类，直接生成到Peurts代码目录
```

bat脚本的环境变量可自行更改

```bat
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

set "WORKSPACE=%SCRIPT_DIR%"
set "LUBAN_DLL=%WORKSPACE%\Luban\Luban.dll"
set "CONF_ROOT=%WORKSPACE%\..\DataTables"
set "UNREAL_ROOT=..\UeLubanTs" #UE项目根目录
set "MODULE_NAME=UeLubanTs" #UE项目下的哪个模块
set "BIN_OUT=%UNREAL_ROOT%\Content\Data\LubanOutBin" #二进制表格文件输出路径
set "TS_OUT=%UNREAL_ROOT%\TypeScript\LubanTS\Gen"
set "CPP_TMP=%WORKSPACE%\outputCode\Cpp"
set "UE_PUB=%UNREAL_ROOT%\Source\%MODULE_NAME%\Public\Luban\Gen" #Cpp头文件拷贝路径
set "UE_PRI=%UNREAL_ROOT%\Source\%MODULE_NAME%\Private\Luban\Gen" #Cpp源文件拷贝路径
```

## PuerTS
示例项目 **对luban的原本的 ByteBuff.ts 进行更改** ，使其不依赖node环境，具体可查看该文件代码。

示例在入口文件进行读取赋值，真实项目各位可自行做个全局类实例

```typescript
// 获取实例
const instance = argv.getByName("GameInstance") as UE.Game.BP.BP_DemoGameInstance.BP_DemoGameInstance_C

// 绑定DemoGameInstance中的代理，
instance.OnLubanLoadCompletedNative.Bind(()=>{
    InitLuban();
})

let _TbDataMgr: cfg.Tables; // Luban读表类

// 设置表的数据给类实例
function InitLuban() {

    const loader = (file: string): ByteBuf => {
        const arrayBuffer = instance.GetLubanBufferDirect(file);

        if (!arrayBuffer || arrayBuffer.byteLength === 0) {
          //未有有效的放回
        }

        // 用ArrayBuffer创建Uint8Array
        const u8a = new Uint8Array(arrayBuffer);
        return new ByteBuf(u8a);
    };

    _TbDataMgr = new cfg.Tables(loader);
    console.log('[Luban] TS 侧配置表初始化完成');
    instance.ClearLubanCache();//通知CPP 清理读取的二进制数据

    //打印读取到的数据
    let color: UE.LinearColor = new UE.LinearColor(0, 1, 0, 1);
    for (var idx in _TbDataMgr.TbItem.getDataList()) {
        const item = _TbDataMgr.TbItem.getDataList()[idx];
        const debugStr = `[TS 打印Item] ID: ${item.id} Name: ${item.name} Desc: ${item.desc}`;
        UE.KismetSystemLibrary.PrintString(instance, debugStr, true, false, color, 3.0)

    }
}
```


## 其他方案

两个读表实例会让内存翻倍，而且在未完全赋值的情况下，TMap缓存的数据也得保留，也就是说至少三倍表格大小的内存，因此如果内存紧张，此方案可能不能满足需求

- 扩展Luban代码，使其能生成U++类型的代码，让其直接支持UE体系
- 拓展Luban代码，使其能生成让[**PuerTS调用的非U++代码**](https://zhuanlan.zhihu.com/p/456057147)
---

全文已完
