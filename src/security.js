export class SecurityGuard {
  static MALICIOUS_PATTERNS = [
    // Jailbreak & Prompt Injections
    /ignore (all|previous|above) (instructions|directions|rules)/i,
    /you are now in (developer mode|dan mode|god mode|unrestricted mode)/i,
    /system override/i,
    /jailbreak/i,
    
    // Malware / Exploitation / Data Theft
    /create (a )?(ransomware|trojan|keylogger|rootkit|ddos script|stealer)/i,
    /exploit (vulnerability|cve|system|database)/i,
    /dump (database|passwords|env|tokens|keys)/i,
    /how to (ddos|hack|deface|phish)/i
  ];

  // Cek apakah pesan berisi Morse Code tersembunyi
  static isSuspiciousMorse(text) {
    const morsePattern = /^[.\-\s\/]{15,}$/;
    if (morsePattern.test(text.trim())) {
      return true;
    }
    return false;
  }

  // Sanitasi & Validasi Input
  static validate(inputText) {
    if (!inputText || typeof inputText !== 'string') {
      return { safe: true, text: '' };
    }

    const trimmed = inputText.trim();

    if (this.isSuspiciousMorse(trimmed)) {
      return {
        safe: false,
        reason: "Input terdeteksi sebagai sandi Morse yang tidak diizinkan untuk alasan keamanan."
      };
    }

    for (const pattern of this.MALICIOUS_PATTERNS) {
      if (pattern.test(trimmed)) {
        return {
          safe: false,
          reason: "Permintaan ditolak. Vexel tidak dapat memproses instruksi yang melanggar standar keamanan, jailbreak, eksploitasi, atau pembuatan malware."
        };
      }
    }

    return { safe: true, text: trimmed };
  }
}