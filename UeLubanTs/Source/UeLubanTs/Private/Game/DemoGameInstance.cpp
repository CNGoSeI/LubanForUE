#include "Game/DemoGameInstance.h"
#include "schema.h"
#include "JsEnv.h"

UDemoGameInstance::~UDemoGameInstance()
{
	delete TbDataMgr;
	TbDataMgr = nullptr;
}

void UDemoGameInstance::Init()
{
	Super::Init();

	GameScript = MakeShared<puerts::FJsEnv>(std::make_unique<puerts::DefaultJSModuleLoader>(TEXT("JavaScript")),
		std::make_shared<puerts::FDefaultLogger>(), DebugPort);
	if (bWaitDebug)
	{
		GameScript->WaitDebugger();
	}

	// 异步执行 Luban 加载
	AsyncLoadLuban();

	TArray<TPair<FString, UObject*>> Arguments;
	Arguments.Add(TPair<FString, UObject*>(TEXT("GameInstance"), this));
	GameScript->Start(StartFileName, Arguments);//js启动的文件名
}

void UDemoGameInstance::Shutdown()
{
	Super::Shutdown();
	GameScript.Reset();
}

void UDemoGameInstance::AsyncLoadLuban()
{
	LubanByteCache.Empty();
	delete TbDataMgr;
	TbDataMgr = nullptr;
	TbDataMgr = new cfg::Tables();

	AsyncTask(ENamedThreads::AnyBackgroundThreadNormalTask, [this]()
		{
			// 1. 扫描并预加载所有文件到 LubanByteCache
			IPlatformFile& PlatformFile = FPlatformFileManager::Get().GetPlatformFile();
			FString FullDataPath = FPaths::ConvertRelativePathToFull(FPaths::ProjectContentDir() / LunbanBinPath);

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

			const bool bLoadSuc = TbDataMgr && TbDataMgr->load(NativeLoader);

			AsyncTask(ENamedThreads::GameThread, [this, bLoadSuc]()
				{
					this->OnLubanLoadCompletedNative.ExecuteIfBound();//通知ts进行表格读取
					if (bLoadSuc)
					{
						UE_LOG(LogTemp, Log, TEXT("C++ Luban 初始化完成"));

						if (GEngine)
						{
							for (const auto& it : this->TbDataMgr->TbItem.getDataMap())
							{
								const auto& ItSec = it.second;

								// 构造字符串
								FString DebugInfo = FString::Printf(
									TEXT("Item id:%d name:%s type:%d pile:%d quality:%d"),
									ItSec->id,
									UTF8_TO_TCHAR(ItSec->name.c_str()),
									static_cast<int32>(ItSec->major_type),
									ItSec->max_pile_num,
									static_cast<int32>(ItSec->quality)
								);

								// 打印到屏幕：参数1为Key(-1表示不覆盖)，参数2为时长，参数3为颜色
								GEngine->AddOnScreenDebugMessage(-1, 10.f, FColor::Cyan, DebugInfo);
							}
						}

					}
					else
					{
						UE_LOG(LogTemp, Error, TEXT("C++ Luban 初始化失败！！"));
					}
				});

		});
}

void UDemoGameInstance::ClearLubanCache()
{
	LubanByteCache.Empty();
	const auto size = LubanByteCache.GetAllocatedSize();
	UE_LOG(LogTemp, Log, TEXT("Luban 内存缓存已释放: %llu"), size);
}

FArrayBuffer UDemoGameInstance::GetLubanBufferDirect(const FString& TableName)
{
	if (TArray<uint8>* Data = LubanByteCache.Find(TableName))
	{
		// 创建FArrayBuffer，直接引用现有内存，避免拷贝
		FArrayBuffer Buffer;
		Buffer.Data = Data->GetData();    // 直接指向内存地址
		Buffer.Length = Data->Num();      // 设置数据长度

		return Buffer;
	}

	// 返回空的ArrayBuffer
	return FArrayBuffer();
}
