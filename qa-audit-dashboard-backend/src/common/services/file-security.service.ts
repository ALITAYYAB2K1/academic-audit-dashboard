import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const DOCX_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // ZIP/OOXML

const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

@Injectable()
export class FileSecurityService {
  private readonly encryptionKey: Buffer | null;

  constructor(private readonly configService: ConfigService) {
    const rawHex = this.configService.get<string>('FILE_ENCRYPTION_KEY')?.trim();
    if (rawHex && /^[0-9a-fA-F]{64}$/.test(rawHex)) {
      this.encryptionKey = Buffer.from(rawHex, 'hex');
    } else {
      this.encryptionKey = null;
    }
  }

  private matchesMagicBytes(head: Buffer, declaredMime: string): boolean {
    switch (declaredMime) {
      case 'application/pdf':
        return head.length >= PDF_MAGIC.length && head.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
      case 'image/png':
        return head.length >= PNG_MAGIC.length && head.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC);
      case 'image/jpeg':
        return head.length >= JPEG_MAGIC.length && head.subarray(0, JPEG_MAGIC.length).equals(JPEG_MAGIC);
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        return head.length >= DOCX_MAGIC.length && head.subarray(0, DOCX_MAGIC.length).equals(DOCX_MAGIC);
      default:
        return false;
    }
  }

  private hasAnyKnownMagic(head: Buffer): boolean {
    return (
      (head.length >= PDF_MAGIC.length && head.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) ||
      (head.length >= PNG_MAGIC.length && head.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) ||
      (head.length >= JPEG_MAGIC.length && head.subarray(0, JPEG_MAGIC.length).equals(JPEG_MAGIC)) ||
      (head.length >= DOCX_MAGIC.length && head.subarray(0, DOCX_MAGIC.length).equals(DOCX_MAGIC))
    );
  }

  verifyMagicBytes(bufferOrPath: Buffer | string, declaredMime: string): void {
    let head: Buffer;
    if (Buffer.isBuffer(bufferOrPath)) {
      head = bufferOrPath.subarray(0, 16);
    } else {
      const fd = fs.openSync(bufferOrPath, 'r');
      try {
        head = Buffer.alloc(16);
        const bytesRead = fs.readSync(fd, head, 0, 16, 0);
        head = head.subarray(0, bytesRead);
      } finally {
        fs.closeSync(fd);
      }
    }

    if (!this.matchesMagicBytes(head, declaredMime)) {
      throw new BadRequestException(
        'File content does not match its declared MIME type (invalid file signature)',
      );
    }
  }

  safeResolvePath(uploadDir: string, storedName: string): string {
    if (!storedName || storedName.includes('\0')) {
      throw new BadRequestException('Invalid stored file name');
    }
    const baseDir = path.resolve(uploadDir);
    const resolved = path.resolve(baseDir, storedName);
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw new BadRequestException('Invalid file path');
    }
    return resolved;
  }

  encryptFileInPlace(filePath: string): void {
    if (!this.encryptionKey) {
      return;
    }
    const plaintext = fs.readFileSync(filePath);
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const payload = Buffer.concat([iv, authTag, ciphertext]);
    fs.writeFileSync(filePath, payload);
  }

  readDecryptedBuffer(filePath: string): Buffer {
    const raw = fs.readFileSync(filePath);
    if (!this.encryptionKey) {
      return raw;
    }
    if (raw.length < IV_LENGTH + AUTH_TAG_LENGTH) {
      return raw;
    }
    try {
      const iv = raw.subarray(0, IV_LENGTH);
      const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
      const ciphertext = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.encryptionKey,
        iv,
      );
      decipher.setAuthTag(authTag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      // Gracefully serve legacy unencrypted files if their magic bytes are valid
      if (this.hasAnyKnownMagic(raw)) {
        return raw;
      }
      throw new BadRequestException('Unable to decrypt stored file');
    }
  }

  sanitizeDownloadFilename(fileName: string): string {
    return path.basename(fileName).replace(/["\r\n\\/;]/g, '_');
  }
}
