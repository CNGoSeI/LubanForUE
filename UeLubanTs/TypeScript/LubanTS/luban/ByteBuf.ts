export enum EDeserializeError {
    OK,
    NOT_ENOUGH,
    EXCEED_SIZE,
}

const MIN_CAPACITY: number = 16;
const f_2power32 = Math.pow(2, 32);

export default class ByteBuf {
    private static emptyBytes: Uint8Array = new Uint8Array(0);
    //private static decoder = new TextDecoder('utf-8');
    private static utf8Decode(bytes: Uint8Array): string {
        let result = '';
        let i = 0;
        
        while (i < bytes.length) {
            const byte = bytes[i];
            
            if (byte < 0x80) {
                // 单字节字符 (0xxxxxxx)
                result += String.fromCharCode(byte);
                i += 1;
            } else if (byte < 0xE0) {
                // 双字节字符 (110xxxxx 10xxxxxx)
                if (i + 1 >= bytes.length) break;
                const codePoint = ((byte & 0x1F) << 6) | (bytes[i + 1] & 0x3F);
                result += String.fromCharCode(codePoint);
                i += 2;
            } else if (byte < 0xF0) {
                // 三字节字符 (1110xxxx 10xxxxxx 10xxxxxx)
                if (i + 2 >= bytes.length) break;
                const codePoint = ((byte & 0x0F) << 12) | 
                                 ((bytes[i + 1] & 0x3F) << 6) | 
                                 (bytes[i + 2] & 0x3F);
                result += String.fromCharCode(codePoint);
                i += 3;
            } else {
                // 四字节字符（简化处理，直接跳过）
                i += 4;
            }
        }
        return result;
    }


    private _bytes: Uint8Array;
    private _view: DataView;
    private _readerIndex: number;
    private _writerIndex: number;

    constructor(bytes?: Uint8Array) {
        this._bytes = bytes || ByteBuf.emptyBytes;
        this._view = new DataView(this._bytes.buffer, this._bytes.byteOffset, this._bytes.byteLength);
        this._readerIndex = 0;
        this._writerIndex = bytes ? bytes.length : 0;
    }

    Replace(bytes: Uint8Array) {
        this._bytes = bytes;
        this._view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        this._readerIndex = 0;
        this._writerIndex = bytes.length;
    }

    Replace2(bytes: Uint8Array, beginPos: number, endPos: number) {
        this._bytes = bytes;
        this._view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        this._readerIndex = beginPos;
        this._writerIndex = endPos;
    }

    get capacity(): number { return this._bytes.length; }
    get size(): number { return this._writerIndex - this._readerIndex; }
    get empty(): boolean { return this._writerIndex <= this._readerIndex; }
    get notEmpty(): boolean { return this._writerIndex > this._readerIndex; }
    get remaining(): number { return this._writerIndex - this._readerIndex; }

    getBytesNotSafe(): Uint8Array { return this._bytes; }

    addReadIndex(add: number) {
        this._readerIndex += add;
    }

    copyData(): Uint8Array {
        const n = this.remaining;
        if (n > 0) {
            return new Uint8Array(this._bytes.buffer.slice(this._readerIndex, this._writerIndex));
        } else {
            return ByteBuf.emptyBytes;
        }
    }

    discardReadBytes() {
        if (this._readerIndex > 0) {
            this._bytes.copyWithin(0, this._readerIndex, this._writerIndex);
            this._writerIndex -= this._readerIndex;
            this._readerIndex = 0;
        }
    }

    clear() {
        this._readerIndex = this._writerIndex = 0;
    }

    private ensureRead(size: number) {
        if (this._readerIndex + size > this._writerIndex) {
            throw new Error("ByteBuf: Read out of range");
        }
    }

    readBool(): boolean {
        this.ensureRead(1);
        return this._view.getUint8(this._readerIndex++) !== 0;
    }

    readByte(): number {
        this.ensureRead(1);
        return this._view.getUint8(this._readerIndex++);
    }

    readShort(): number {
        this.ensureRead(1);
        const h = this._view.getUint8(this._readerIndex);
        if (h < 0x80) {
            this._readerIndex++;
            return h;
        } else if (h < 0xc0) {
            this.ensureRead(2);
            const x = this._view.getUint16(this._readerIndex, false) & 0x3fff;
            this._readerIndex += 2;
            return x;
        } else if (h === 0xff) {
            this.ensureRead(3);
            const x = this._view.getInt16(this._readerIndex + 1, false);
            this._readerIndex += 3;
            return x;
        } else {
            throw new Error("Invalid short encoding");
        }
    }

    readInt(): number {
        this.ensureRead(1);
        const h = this._view.getUint8(this._readerIndex);
        if (h < 0x80) {
            this._readerIndex++;
            return h;
        } else if (h < 0xc0) {
            this.ensureRead(2);
            const x = this._view.getUint16(this._readerIndex, false) & 0x3fff;
            this._readerIndex += 2;
            return x;
        } else if (h < 0xe0) {
            this.ensureRead(3);
            const x = ((h & 0x1f) << 16) | this._view.getUint16(this._readerIndex + 1, false);
            this._readerIndex += 3;
            return x;
        } else if (h < 0xf0) {
            this.ensureRead(4);
            const x = this._view.getInt32(this._readerIndex, false) & 0x0fffffff;
            this._readerIndex += 4;
            return x;
        } else {
            this.ensureRead(5);
            const x = this._view.getInt32(this._readerIndex + 1, false);
            this._readerIndex += 5;
            return x;
        }
    }

    readFint(): number {
        this.ensureRead(4);
        const x = this._view.getInt32(this._readerIndex, true);
        this._readerIndex += 4;
        return x;
    }

    readLongAsNumber(): number {
        this.ensureRead(1);
        const h = this._view.getUint8(this._readerIndex);
        if (h < 0x80) {
            this._readerIndex++;
            return h;
        } else if (h < 0xc0) {
            this.ensureRead(2);
            const x = this._view.getUint16(this._readerIndex, false) & 0x3fff;
            this._readerIndex += 2;
            return x;
        } else if (h < 0xe0) {
            this.ensureRead(3);
            const x = ((h & 0x1f) << 16) | this._view.getUint16(this._readerIndex + 1, false);
            this._readerIndex += 3;
            return x;
        } else if (h < 0xf0) {
            this.ensureRead(4);
            const x = this._view.getInt32(this._readerIndex, false) & 0x0fffffff;
            this._readerIndex += 4;
            return x;
        } else if (h < 0xf8) {
            this.ensureRead(5);
            const xl = this._view.getUint32(this._readerIndex + 1, false);
            const xh = h & 0x07;
            this._readerIndex += 5;
            return xh * 0x100000000 + xl;
        } else if (h < 0xfc) {
            this.ensureRead(6);
            const xl = this._view.getUint32(this._readerIndex + 2, false);
            const xh = this._view.getUint16(this._readerIndex, false) & 0x3ff;
            this._readerIndex += 6;
            return xh * 0x100000000 + xl;
        } else if (h < 0xfe) {
            this.ensureRead(7);
            const xl = this._view.getUint32(this._readerIndex + 3, false);
            const xh = (this._view.getUint32(this._readerIndex, false) >> 8) & 0x1ffff;
            this._readerIndex += 7;
            return xh * 0x100000000 + xl;
        } else if (h < 0xff) {
            this.ensureRead(8);
            const xl = this._view.getUint32(this._readerIndex + 4, false);
            const xh = this._view.getUint32(this._readerIndex, false) & 0xffffff;
            this._readerIndex += 8;
            return xh * f_2power32 + xl;
        } else {
            this.ensureRead(9);
            const x = this._view.getBigInt64(this._readerIndex + 1, false);
            this._readerIndex += 9;
            return Number(x);
        }
    }

    readLong(): bigint {
        this.ensureRead(1);
        const h = this._view.getUint8(this._readerIndex);
        if (h < 0x80) {
            this._readerIndex++;
            return BigInt(h);
        } else if (h < 0xc0) {
            this.ensureRead(2);
            const x = this._view.getUint16(this._readerIndex, false) & 0x3fff;
            this._readerIndex += 2;
            return BigInt(x);
        } else if (h < 0xe0) {
            this.ensureRead(3);
            const x = ((h & 0x1f) << 16) | this._view.getUint16(this._readerIndex + 1, false);
            this._readerIndex += 3;
            return BigInt(x);
        } else if (h < 0xf0) {
            this.ensureRead(4);
            const x = this._view.getInt32(this._readerIndex, false) & 0x0fffffff;
            this._readerIndex += 4;
            return BigInt(x);
        } else if (h < 0xf8) {
            this.ensureRead(5);
            const xl = this._view.getUint32(this._readerIndex + 1, false);
            const xh = h & 0x07;
            this._readerIndex += 5;
            return BigInt(xh) * BigInt(0x100000000) + BigInt(xl);
        } else if (h < 0xfc) {
            this.ensureRead(6);
            const xl = this._view.getUint32(this._readerIndex + 2, false);
            const xh = this._view.getUint16(this._readerIndex, false) & 0x3ff;
            this._readerIndex += 6;
            return BigInt(xh) * BigInt(0x100000000) + BigInt(xl);
        } else if (h < 0xfe) {
            this.ensureRead(7);
            const xl = this._view.getUint32(this._readerIndex + 3, false);
            const xh = (this._view.getUint32(this._readerIndex, false) >> 8) & 0x1ffff;
            this._readerIndex += 7;
            return BigInt(xh) * BigInt(0x100000000) + BigInt(xl);
        } else if (h < 0xff) {
            this.ensureRead(8);
            const xl = this._view.getUint32(this._readerIndex + 4, false);
            const xh = this._view.getUint32(this._readerIndex, false) & 0xffffff;
            this._readerIndex += 8;
            return (BigInt(xh) << BigInt(32)) | BigInt(xl);
        } else {
            this.ensureRead(9);
            const x = this._view.getBigInt64(this._readerIndex + 1, false);
            this._readerIndex += 9;
            return x;
        }
    }

    readFloat(): number {
        this.ensureRead(4);
        const x = this._view.getFloat32(this._readerIndex, true);
        this._readerIndex += 4;
        return x;
    }

    readDouble(): number {
        this.ensureRead(8);
        const x = this._view.getUint8(this._readerIndex); // Luban 内部可能有特殊标记，但标准是 getFloat64
        const val = this._view.getFloat64(this._readerIndex, true);
        this._readerIndex += 8;
        return val;
    }

    readSize(): number {
        return this.readInt();
    }

    readString(): string {
        const n = this.readSize();
        if (n > 0) {
            this.ensureRead(n);
            const sub = new Uint8Array(this._bytes.buffer, this._bytes.byteOffset + this._readerIndex, n);
            const s = ByteBuf.utf8Decode(sub);
            this._readerIndex += n;
            return s;
        }
        return "";
    }

    readBytes(): Uint8Array {
        const n = this.readSize();
        if (n > 0) {
            this.ensureRead(n);
            const x = this._bytes.slice(this._readerIndex, this._readerIndex + n);
            this._readerIndex += n;
            return x;
        }
        return ByteBuf.emptyBytes;
    }

    readArrayBuffer(): ArrayBuffer {
        return this.readBytes().buffer as ArrayBuffer;
    }

    SkipBytes() {
        const n = this.readSize();
        this.ensureRead(n);
        this._readerIndex += n;
    }
}