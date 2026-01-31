//入口文件
import * as UE from 'ue'
import ByteBuf from './LubanTS/luban/ByteBuf';
import * as cfg from './LubanTS/Gen/schema'; // 这里的路径根据你 schema.ts 的实际位置修改
import {$ref, $unref, $set, argv, on, toManualReleaseDelegate, releaseManualReleaseDelegate, blueprint} from 'puerts';

let obj = new UE.Pawn;

console.log("----------------------------------------------------");
console.log("Pawn Name: ", obj.GetName())


// 获取实例
const instance = argv.getByName("GameInstance") as UE.Game.BP.BP_DemoGameInstance.BP_DemoGameInstance_C

instance.OnLubanLoadCompletedNative.Bind(()=>{
    InitLuban();
})

let _TbDataMgr: cfg.Tables;

function InitLuban() {

    const loader = (file: string): ByteBuf => {
        // 直接获取ArrayBuffer，避免逐字节拷贝
        const arrayBuffer = instance.GetLubanBufferDirect(file);

        if (!arrayBuffer || arrayBuffer.byteLength === 0) {
            console.error(`[Luban] 找不到配置表数据: ${file}`);
            return new ByteBuf(new Uint8Array(0));
        }

        // 直接使用ArrayBuffer创建Uint8Array视图，零拷贝
        const u8a = new Uint8Array(arrayBuffer);
        return new ByteBuf(u8a);
    };

    _TbDataMgr = new cfg.Tables(loader);
    console.log('[Luban] TS 侧配置表初始化完成');
    instance.ClearLubanCache();

    let color: UE.LinearColor = new UE.LinearColor(0, 1, 0, 1);
    for (var idx in _TbDataMgr.TbItem.getDataList()) {
        const item = _TbDataMgr.TbItem.getDataList()[idx];
        const debugStr = `[TS 打印Item] ID: ${item.id} Name: ${item.name} Desc: ${item.desc}`;
        UE.KismetSystemLibrary.PrintString(instance, debugStr, true, false, color, 3.0)

    }
}

on('unhandledRejection', function(reason: any) {
    console.log('Stared Puerts');
});

new Promise(()=>{
    throw new Error('unhandled rejection');
});