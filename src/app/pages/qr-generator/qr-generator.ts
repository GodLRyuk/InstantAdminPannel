import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toDataURL } from 'qrcode';

@Component({
  selector: 'app-qr-generator',
  imports: [FormsModule],
  templateUrl: './qr-generator.html',
  styleUrl: './qr-generator.css',
})
export class QrGenerator {
  link = '';
  png = '';
  error = '';
  generating = false;

  clearResult(): void {
    this.png = '';
    this.error = '';
  }

  async generate(): Promise<void> {
    if (this.generating) return;
    this.clearResult();
    const link = this.link.trim();
    if (!this.isPlayStoreLink(link)) {
      this.error = 'Enter a valid Google Play Store link.';
      return;
    }

    this.generating = true;
    try {
      // Encode the original link to preserve referral parameters and their escaping.
      this.png = await toDataURL(link, { errorCorrectionLevel: 'M', scale: 8, margin: 4 });
    } catch {
      this.error = 'Could not generate a QR code. Check the link and try again.';
    } finally {
      this.generating = false;
    }
  }

  private isPlayStoreLink(link: string): boolean {
    try {
      const url = new URL(link);
      return (url.protocol === 'https:' || url.protocol === 'http:') &&
        url.hostname === 'play.google.com' && !url.username && !url.password;
    } catch {
      return false;
    }
  }
}
