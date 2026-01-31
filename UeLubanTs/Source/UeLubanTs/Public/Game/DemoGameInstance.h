#pragma once

#include "CoreMinimal.h"
#include "ArrayBuffer.h"
#include "Engine/GameInstance.h"
#include "DemoGameInstance.generated.h"

DECLARE_DYNAMIC_DELEGATE(FOnLubanLoadCompletedNative);

namespace v8
{
	class ArrayBuffer;
}

namespace puerts
{
	class FJsEnv;
}

namespace cfg
{
	class Tables;
}

UCLASS()
class UELUBANTS_API UDemoGameInstance : public UGameInstance
{
	GENERATED_BODY()

public:
	virtual void Init() override;
	virtual void Shutdown() override;
	virtual ~UDemoGameInstance();

	
	UFUNCTION(BlueprintCallable, Category = "Luban")
	FArrayBuffer GetLubanBufferDirect(const FString& TableName);// 直接返回ArrayBuffer

	UFUNCTION(BlueprintCallable, Category = "Luban")
	void ClearLubanCache();

	UPROPERTY()
	FOnLubanLoadCompletedNative OnLubanLoadCompletedNative;

protected:
	UPROPERTY(EditDefaultsOnly, DisplayName = "是否等待调试", Category = "PuerTS")
	bool bWaitDebug{ false };

	UPROPERTY(EditDefaultsOnly, DisplayName = "TS入口文件", Category = "PuerTS")
	FString StartFileName{ "QuickStart" };

	UPROPERTY(EditDefaultsOnly, DisplayName = "调试端口", Category = "PuerTS")
	int DebugPort{ 8080 };

	UPROPERTY(EditDefaultsOnly, DisplayName = "Luban二进制文件路径", Category = "Luban")
	FString LunbanBinPath{ "Data\\LubanOutBin" };

private:
	void AsyncLoadLuban();// 异步加载Luban
	TSharedPtr<puerts::FJsEnv> GameScript;
	cfg::Tables* TbDataMgr{ nullptr }; //这个没法unique，裸指针吧
	TMap<FString, TArray<uint8>> LubanByteCache;// 临时缓存，初始化完后清空
	
};
