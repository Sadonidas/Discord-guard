/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  DISCORD GUARD BOT — Tek dosyadan tüm ayarlar
 *  Tüm koruma limitleri, roller, kanallar ve mesajlar buradan düzenlenir.
 * ═══════════════════════════════════════════════════════════════════════════
 */

require('dotenv').config();
const dns = require('node:dns').promises;
const {
  Client,
  GatewayIntentBits,
  Partials,
  PermissionsBitField,
  EmbedBuilder,
  AuditLogEvent,
  ChannelType,
} = require('discord.js');

let ProxyAgent;
try {
  ({ ProxyAgent } = require('undici'));
} catch {
  ProxyAgent = null;
}

const { GoogleGenAI } = require('@google/genai');

// ═══════════════════════════════════════════════════════════════════════════
//  AYARLAR — Sadece bu bölümü düzenlemeniz yeterli
// ═══════════════════════════════════════════════════════════════════════════

const AYARLAR = {
  // Bot sahipleri — tam yetki, korumadan muaf
  sahipIdleri: [
    '421017304487165953',
  ],

  // Güvenilir kullanıcılar — korumadan muaf (sahipler otomatik dahil)
  guvenliListe: [
    // '123456789012345678',
  ],

  // Log mesajlarının gönderileceği kanal ID (boş = otomatik oluşturulur)
  logKanalId: '',

  // Koruma aç/kapa
  korumalar: {
    antiRaid: true,           // Toplu üye girişi
    antiKanal: true,          // Kanal silme/oluşturma spam
    antiRol: true,            // Rol silme/oluşturma spam
    antiBan: true,            // Toplu ban
    antiKick: true,           // Toplu kick
    antiWebhook: true,        // Webhook oluşturma
    antiSpam: true,           // Mesaj spam
    antiEtiket: true,         // @everyone / @here spam
    antiBot: true,            // Yetkisiz bot ekleme
    antiSunucu: true,         // Sunucu ayarı değişikliği
    antiEmoji: true,          // Emoji silme spam
    antiTimeout: true,        // Toplu timeout
    antiAi: true,             // Gemini ile link/şüpheli mesaj taraması
  },

  // Limitler (belirli sürede maksimum işlem sayısı)
  limitler: {
    uyeGiris: { sayi: 5, saniye: 10 },       // 10 sn'de 5 üye = raid
    kanalSil: { sayi: 3, saniye: 30 },
    kanalOlustur: { sayi: 5, saniye: 30 },
    rolSil: { sayi: 3, saniye: 30 },
    rolOlustur: { sayi: 5, saniye: 30 },
    ban: { sayi: 3, saniye: 30 },
    kick: { sayi: 5, saniye: 30 },
    webhook: { sayi: 3, saniye: 30 },
    emojiSil: { sayi: 5, saniye: 30 },
    timeout: { sayi: 5, saniye: 30 },
    mesajSpam: { sayi: 7, saniye: 5 },      // 5 sn'de 7 mesaj
    etiketSpam: { sayi: 2, saniye: 60 },    // 1 dk'da 2 everyone/here
  },

  // Ceza türü: 'ban' | 'kick' | 'rolAl' | 'timeout'
  ceza: 'ban',
  timeoutSuresi: 60 * 60 * 1000, // 1 saat (ms) — ceza 'timeout' ise

  // Raid modunda yeni hesaplara otomatik ceza (gün)
  yeniHesapGun: 7,

  // Spam filtresi
  spam: {
    tekrarlayanMesaj: true,
    buyukHarfOrani: 0.7,      // %70'den fazla büyük harf
    minMesajUzunlugu: 10,
    linkEngelle: false,        // true = link atanları uyar/cezalandır
    inviteEngelle: true,       // Discord davet linklerini engelle
  },

  // Yapay zeka koruma filtresi (sadece link veya şüpheli kelime içeren mesajlar taranır)
  aiKoruma: {
    model: 'gemini-2.5-flash',
    anahtarKelimeler: [
      'nitro', 'bedava', 'free nitro', 'steam gift', 'airdrop', 'crypto',
      'verify account', 'doğrula', 'şifreni', 'password', 'phishing',
      'hack', 'cheat', 'dolandır', 'scam', 'giveaway', 'çekiliş kazan',
    ],
    uyariMesaji: '⚠️ {kullanici}, mesajın yapay zeka tarafından zararlı bulundu ve silindi. Sebep: {sebep}',
  },

  // Komut öneki (eski tarz komutlar için)
  onEk: '!',

  // Bot durum mesajı
  durum: '🛡️ Sunucuyu koruyor',

  // Mesajlar (Türkçe)
  mesajlar: {
    korumaTetiklendi: '🚨 **Koruma tetiklendi!** İhlal: `{ihlal}` — Kullanıcı: {kullanici}',
    raidTespit: '⚠️ **Raid tespit edildi!** Sunucu kilitlendi.',
    kilitAcildi: '✅ Sunucu kilidi kaldırıldı.',
    guvenliEklendi: '✅ {kullanici} güvenli listeye eklendi.',
    guvenliCikarildi: '❌ {kullanici} güvenli listeden çıkarıldı.',
    yetkisiz: '❌ Bu komutu kullanma yetkiniz yok.',
  },

  // Kilit modunda @everyone'dan kaldırılacak izinler
  kilitIzinleri: [
    PermissionsBitField.Flags.SendMessages,
    PermissionsBitField.Flags.AddReactions,
    PermissionsBitField.Flags.CreatePublicThreads,
    PermissionsBitField.Flags.SendMessagesInThreads,
    PermissionsBitField.Flags.Connect,
    PermissionsBitField.Flags.Speak,
  ],
};

// ═══════════════════════════════════════════════════════════════════════════
//  BOT ÇEKİRDEĞİ — Bu bölümü düzenlemenize gerek yok
// ═══════════════════════════════════════════════════════════════════════════

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || null;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || null;
const HTTPS_PROXY = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || null;
const BAGLANTI_TIMEOUT = Number(process.env.BAGLANTI_TIMEOUT) || 30000;
const BAGLANTI_DENEME = Number(process.env.BAGLANTI_DENEME) || 3;

if (!TOKEN) {
  console.error('❌ DISCORD_TOKEN bulunamadı! .env dosyası oluşturun.');
  process.exit(1);
}

const clientOptions = {
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildEmojisAndStickers,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
  rest: {
    timeout: BAGLANTI_TIMEOUT,
  },
};

if (HTTPS_PROXY && ProxyAgent) {
  clientOptions.rest.agent = new ProxyAgent(HTTPS_PROXY);
  console.log(`🔌 Proxy kullanılıyor: ${HTTPS_PROXY}`);
}

const client = new Client(clientOptions);

const gemini = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

// Geçici sayaçlar ve durum
const sayaclar = new Map();       // userId -> [{ zaman, tip }]
const mesajSayac = new Map();     // userId -> [{ zaman, icerik }]
const kilitliSunucular = new Set();
const logKanallari = new Map();   // guildId -> channelId

// ─── Yardımcı fonksiyonlar ───────────────────────────────────────────────

function guvenliMi(userId) {
  return (
    AYARLAR.sahipIdleri.includes(userId) ||
    AYARLAR.guvenliListe.includes(userId)
  );
}

function sahipMi(userId) {
  return AYARLAR.sahipIdleri.includes(userId);
}

function sayacEkle(userId, tip) {
  const simdi = Date.now();
  const limit = AYARLAR.limitler[tip];
  if (!limit) return false;

  const tumKayitlar = sayaclar.get(userId) || [];
  const gecerli = tumKayitlar.filter(
    (k) => k.tip === tip && simdi - k.zaman < limit.saniye * 1000
  );
  gecerli.push({ zaman: simdi, tip });

  const diger = tumKayitlar.filter(
    (k) => k.tip !== tip || simdi - k.zaman >= limit.saniye * 1000
  );
  sayaclar.set(userId, [...diger, ...gecerli]);

  return gecerli.length >= limit.sayi;
}

async function logGonder(guild, embed) {
  try {
    let kanalId = AYARLAR.logKanalId || logKanallari.get(guild.id);
    let kanal = kanalId ? guild.channels.cache.get(kanalId) : null;

    if (!kanal) {
      kanal = guild.channels.cache.find(
        (c) => c.name === 'guard-log' && c.type === ChannelType.GuildText
      );
      if (!kanal && guild.members.me.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
        kanal = await guild.channels.create({
          name: 'guard-log',
          type: ChannelType.GuildText,
          permissionOverwrites: [
            { id: guild.id, deny: [PermissionsBitField.Flags.ViewChannel] },
            { id: client.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] },
          ],
          reason: 'Guard bot log kanalı',
        });
        logKanallari.set(guild.id, kanal.id);
      }
    }

    if (kanal?.isTextBased()) {
      await kanal.send({ embeds: [embed] });
    }
  } catch (err) {
    console.error('Log gönderilemedi:', err.message);
  }
}

async function cezalandir(guild, userId, sebep, ihlal) {
  if (guvenliMi(userId)) return;

  const embed = new EmbedBuilder()
    .setColor(0xff0000)
    .setTitle('🛡️ Guard — Koruma Tetiklendi')
    .addFields(
      { name: 'İhlal', value: ihlal, inline: true },
      { name: 'Kullanıcı', value: `<@${userId}> (\`${userId}\`)`, inline: true },
      { name: 'Ceza', value: AYARLAR.ceza, inline: true },
      { name: 'Sebep', value: sebep },
    )
    .setTimestamp();

  await logGonder(guild, embed);

  try {
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) return;

    const botMember = guild.members.me;
    if (!botMember || member.roles.highest.position >= botMember.roles.highest.position) return;

    switch (AYARLAR.ceza) {
      case 'ban':
        if (botMember.permissions.has(PermissionsBitField.Flags.BanMembers)) {
          await member.ban({ reason: `[Guard] ${sebep}` });
        }
        break;
      case 'kick':
        if (botMember.permissions.has(PermissionsBitField.Flags.KickMembers)) {
          await member.kick(`[Guard] ${sebep}`);
        }
        break;
      case 'rolAl':
        await member.roles.set([], `[Guard] ${sebep}`);
        break;
      case 'timeout':
        if (botMember.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
          await member.timeout(AYARLAR.timeoutSuresi, `[Guard] ${sebep}`);
        }
        break;
    }
  } catch (err) {
    console.error('Ceza uygulanamadı:', err.message);
  }
}

async function auditLogYapan(guild, tip, hedefId) {
  try {
    const logs = await guild.fetchAuditLogs({ type: tip, limit: 5 });
    const entry = logs.entries.find(
      (e) => e.target?.id === hedefId && Date.now() - e.createdTimestamp < 5000
    );
    return entry?.executor?.id || null;
  } catch {
    return null;
  }
}

function spamMi(message) {
  const { spam, limitler } = AYARLAR;
  const icerik = message.content;
  const userId = message.author.id;
  const simdi = Date.now();

  // Mesaj sayacı
  const kayitlar = (mesajSayac.get(userId) || []).filter((k) => simdi - k.zaman < limitler.mesajSpam.saniye * 1000);
  kayitlar.push({ zaman: simdi, icerik });
  mesajSayac.set(userId, kayitlar);

  if (kayitlar.length >= limitler.mesajSpam.sayi) return 'Mesaj spam';

  // Tekrarlayan mesaj
  if (spam.tekrarlayanMesaj) {
    const ayni = kayitlar.filter((k) => k.icerik === icerik);
    if (ayni.length >= 3) return 'Tekrarlayan mesaj';
  }

  // Büyük harf
  if (icerik.length >= spam.minMesajUzunlugu) {
    const buyuk = (icerik.match(/[A-ZÇĞİÖŞÜ]/g) || []).length;
    if (buyuk / icerik.length > spam.buyukHarfOrani) return 'Aşırı büyük harf';
  }

  // Davet linki
  if (spam.inviteEngelle && /discord\.gg\/|discord\.com\/invite\//i.test(icerik)) {
    return 'Davet linki';
  }

  // Genel link
  if (spam.linkEngelle && /https?:\/\//i.test(icerik)) {
    return 'Link paylaşımı';
  }

  return null;
}

const LINK_REGEX = /https?:\/\/|www\.\S+/i;

function linkVarMi(icerik) {
  return LINK_REGEX.test(icerik) || /discord\.gg\/|discord\.com\/invite\//i.test(icerik);
}

function supheliKelimeVarMi(icerik) {
  const kucuk = icerik.toLocaleLowerCase('tr');
  return AYARLAR.aiKoruma.anahtarKelimeler.some((kelime) =>
    kucuk.includes(kelime.toLocaleLowerCase('tr'))
  );
}

function aiTaramaGerekliMi(icerik) {
  return linkVarMi(icerik) || supheliKelimeVarMi(icerik);
}

async function aiMesajZararliMi(message) {
  if (!gemini) return null;

  const icerik = message.content.trim();
  if (!icerik) return null;

  const prompt = [
    'Sen bir Discord sunucu moderasyon asistanısın.',
    'Aşağıdaki mesajı zararlı içerik açısından değerlendir.',
    '',
    'Zararlı say: phishing, dolandırıcılık, scam, malware linkleri, NSFW/reşit olmayan içerik,',
    'nefret söylemi, tehdit, kişisel bilgi isteme, sahte nitro/hediye, toksik davranış.',
    '',
    'Zararsız say: normal sohbet, masum link paylaşımı (YouTube, GitHub vb.), şaka, oyun tartışması.',
    '',
    'Yalnızca geçerli JSON döndür, başka metin ekleme:',
    '{"zararli": true veya false, "sebep": "kısa Türkçe açıklama"}',
    '',
    'Mesaj:',
    `"""${icerik}"""`,
  ].join('\n');

  try {
    const yanit = await gemini.models.generateContent({
      model: AYARLAR.aiKoruma.model,
      contents: prompt,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'object',
          properties: {
            zararli: { type: 'boolean' },
            sebep: { type: 'string' },
          },
          required: ['zararli', 'sebep'],
        },
      },
    });

    const metin = yanit.text?.trim();
    if (!metin) return null;

    const sonuc = JSON.parse(metin);
    return {
      zararli: Boolean(sonuc.zararli),
      sebep: String(sonuc.sebep || 'Zararlı içerik'),
    };
  } catch (err) {
    console.error('AI tarama hatası:', err.message);
    return null;
  }
}

async function aiKorumaUygula(message) {
  const sonuc = await aiMesajZararliMi(message);
  if (!sonuc?.zararli) return false;

  await message.delete().catch(() => {});

  const uyari = AYARLAR.aiKoruma.uyariMesaji
    .replace('{kullanici}', `<@${message.author.id}>`)
    .replace('{sebep}', sonuc.sebep);

  await message.channel.send(uyari).catch(() => {});

  await logGonder(
    message.guild,
    new EmbedBuilder()
      .setColor(0xff3366)
      .setTitle('🤖 AI Koruma — Mesaj Silindi')
      .addFields(
        { name: 'Kullanıcı', value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
        { name: 'Kanal', value: `<#${message.channel.id}>`, inline: true },
        { name: 'Sebep', value: sonuc.sebep },
        { name: 'Mesaj', value: message.content.slice(0, 1000) || '(boş)' },
      )
      .setTimestamp()
  );

  return true;
}

async function sunucuKilitle(guild, sebep) {
  if (kilitliSunucular.has(guild.id)) return;
  kilitliSunucular.add(guild.id);

  const everyone = guild.roles.everyone;

  for (const kanal of guild.channels.cache.values()) {
    if (!kanal.permissionOverwrites) continue;
    try {
      await kanal.permissionOverwrites.edit(everyone, {
        SendMessages: false,
        AddReactions: false,
        Connect: kanal.isVoiceBased() ? false : undefined,
        Speak: kanal.isVoiceBased() ? false : undefined,
      });
    } catch { /* kanal izni yoksa atla */ }
  }

  const embed = new EmbedBuilder()
    .setColor(0xff6600)
    .setTitle('🔒 Sunucu Kilitlendi')
    .setDescription(sebep)
    .setTimestamp();

  await logGonder(guild, embed);
}

async function sunucuKilitAc(guild) {
  if (!kilitliSunucular.has(guild.id)) return;
  kilitliSunucular.delete(guild.id);

  const everyone = guild.roles.everyone;
  for (const kanal of guild.channels.cache.values()) {
    if (!kanal.permissionOverwrites) continue;
    try {
      await kanal.permissionOverwrites.delete(everyone);
    } catch { /* atla */ }
  }

  await logGonder(
    guild,
    new EmbedBuilder()
      .setColor(0x00ff00)
      .setTitle('🔓 Sunucu Kilidi Açıldı')
      .setTimestamp()
  );
}

// ─── Slash komutları kayıt ─────────────────────────────────────────────────

const slashKomutlar = [
  { name: 'koruma', description: 'Koruma durumunu gösterir' },
  { name: 'kilitle', description: 'Sunucuyu kilitler (sadece sahip)' },
  { name: 'kilitac', description: 'Sunucu kilidini açar (sadece sahip)' },
  { name: 'guvenli', description: 'Kullanıcıyı güvenli listeye ekler', options: [{ name: 'kullanici', type: 6, description: 'Kullanıcı', required: true }] },
  { name: 'guvenlicikar', description: 'Kullanıcıyı güvenli listeden çıkarır', options: [{ name: 'kullanici', type: 6, description: 'Kullanıcı', required: true }] },
  { name: 'guvenliliste', description: 'Güvenli listeyi gösterir' },
  { name: 'yardim', description: 'Bot komutlarını listeler' },
];

// ─── Event: Hazır ────────────────────────────────────────────────────────

client.once('ready', async () => {
  console.log(`✅ ${client.user.tag} aktif — ${client.guilds.cache.size} sunucu`);

  if (AYARLAR.korumalar.antiAi) {
    if (gemini) {
      console.log(`✅ AI koruma aktif — model: ${AYARLAR.aiKoruma.model}`);
    } else {
      console.warn('⚠️  AI koruma açık ama GEMINI_API_KEY yok — .env dosyasına ekleyin');
    }
  }

  client.user.setActivity(AYARLAR.durum, { type: 3 });

  try {
    if (GUILD_ID) {
      const guild = client.guilds.cache.get(GUILD_ID);
      if (guild) await guild.commands.set(slashKomutlar);
    } else {
      await client.application.commands.set(slashKomutlar);
    }
    console.log('✅ Slash komutları kaydedildi');
  } catch (err) {
    console.error('Slash komut hatası:', err.message);
  }
});

// ─── Event: Üye katılım (Anti-Raid) ──────────────────────────────────────

client.on('guildMemberAdd', async (member) => {
  if (!AYARLAR.korumalar.antiRaid || member.user.bot) return;
  if (GUILD_ID && member.guild.id !== GUILD_ID) return;

  const hesapYasi = Date.now() - member.user.createdTimestamp;
  const yeniHesap = hesapYasi < AYARLAR.yeniHesapGun * 24 * 60 * 60 * 1000;

  // Raid sayacı — executor yok, sunucu geneli
  const raidKey = `raid_${member.guild.id}`;
  if (sayacEkle(raidKey, 'uyeGiris')) {
    await sunucuKilitle(member.guild, AYARLAR.mesajlar.raidTespit);
    return;
  }

  if (yeniHesap && AYARLAR.korumalar.antiRaid) {
    try {
      if (member.kickable) {
        await member.kick(`[Guard] Yeni hesap (${AYARLAR.yeniHesapGun} günden küçük)`);
        await logGonder(
          member.guild,
          new EmbedBuilder()
            .setColor(0xffaa00)
            .setTitle('👤 Yeni Hesap Engellendi')
            .setDescription(`${member.user.tag} — hesap yaşı: ${Math.floor(hesapYasi / 86400000)} gün`)
            .setTimestamp()
        );
      }
    } catch { /* yetki yok */ }
  }
});

// ─── Event: Bot ekleme koruması ──────────────────────────────────────────

client.on('guildMemberAdd', async (member) => {
  if (!AYARLAR.korumalar.antiBot || !member.user.bot) return;

  const ekleyenId = await auditLogYapan(member.guild, AuditLogEvent.BotAdd, member.id);
  if (!ekleyenId || guvenliMi(ekleyenId)) return;

  try {
    await member.kick('[Guard] Yetkisiz bot eklendi');
    await cezalandir(member.guild, ekleyenId, 'Yetkisiz bot ekleme', 'Anti-Bot');
  } catch { /* */ }
});

// ─── Event: Kanal koruması ───────────────────────────────────────────────

client.on('channelDelete', async (channel) => {
  if (!AYARLAR.korumalar.antiKanal || !channel.guild) return;

  const yapanId = await auditLogYapan(channel.guild, AuditLogEvent.ChannelDelete, channel.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'kanalSil')) {
    await cezalandir(channel.guild, yapanId, 'Toplu kanal silme', 'Anti-Kanal');
    await sunucuKilitle(channel.guild, '🚨 Toplu kanal silme tespit edildi!');
  }

  // Kanalı geri oluşturmayı dene
  try {
    const guild = channel.guild;
    const bot = guild.members.me;
    if (bot?.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
      await guild.channels.create({
        name: channel.name,
        type: channel.type,
        parent: channel.parentId,
        position: channel.rawPosition,
        reason: '[Guard] Silinen kanal geri yüklendi',
      });
    }
  } catch { /* */ }
});

client.on('channelCreate', async (channel) => {
  if (!AYARLAR.korumalar.antiKanal || !channel.guild) return;

  const yapanId = await auditLogYapan(channel.guild, AuditLogEvent.ChannelCreate, channel.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'kanalOlustur')) {
    await cezalandir(channel.guild, yapanId, 'Toplu kanal oluşturma', 'Anti-Kanal');
    try { await channel.delete('[Guard] Spam kanal silindi'); } catch { /* */ }
  }
});

// ─── Event: Rol koruması ─────────────────────────────────────────────────

client.on('roleDelete', async (role) => {
  if (!AYARLAR.korumalar.antiRol) return;

  const yapanId = await auditLogYapan(role.guild, AuditLogEvent.RoleDelete, role.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'rolSil')) {
    await cezalandir(role.guild, yapanId, 'Toplu rol silme', 'Anti-Rol');
    await sunucuKilitle(role.guild, '🚨 Toplu rol silme tespit edildi!');
  }
});

client.on('roleCreate', async (role) => {
  if (!AYARLAR.korumalar.antiRol) return;

  const yapanId = await auditLogYapan(role.guild, AuditLogEvent.RoleCreate, role.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'rolOlustur')) {
    await cezalandir(role.guild, yapanId, 'Toplu rol oluşturma', 'Anti-Rol');
    try { await role.delete('[Guard] Spam rol silindi'); } catch { /* */ }
  }
});

// ─── Event: Ban / Kick / Timeout ─────────────────────────────────────────

client.on('guildBanAdd', async (ban) => {
  if (!AYARLAR.korumalar.antiBan) return;

  const yapanId = await auditLogYapan(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'ban')) {
    await cezalandir(ban.guild, yapanId, 'Toplu ban', 'Anti-Ban');
    try { await ban.guild.members.unban(ban.user, '[Guard] Yetkisiz ban geri alındı'); } catch { /* */ }
  }
});

client.on('guildMemberRemove', async (member) => {
  if (!AYARLAR.korumalar.antiKick) return;

  const yapanId = await auditLogYapan(member.guild, AuditLogEvent.MemberKick, member.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'kick')) {
    await cezalandir(member.guild, yapanId, 'Toplu kick', 'Anti-Kick');
  }
});

// ─── Event: Webhook ──────────────────────────────────────────────────────

client.on('webhookUpdate', async (channel) => {
  if (!AYARLAR.korumalar.antiWebhook) return;

  const yapanId = await auditLogYapan(channel.guild, AuditLogEvent.WebhookCreate, channel.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'webhook')) {
    await cezalandir(channel.guild, yapanId, 'Webhook spam', 'Anti-Webhook');
    try {
      const hooks = await channel.fetchWebhooks();
      for (const hook of hooks.values()) {
        if (hook.owner?.id === yapanId) await hook.delete('[Guard]');
      }
    } catch { /* */ }
  }
});

// ─── Event: Emoji ────────────────────────────────────────────────────────

client.on('emojiDelete', async (emoji) => {
  if (!AYARLAR.korumalar.antiEmoji) return;

  const yapanId = await auditLogYapan(emoji.guild, AuditLogEvent.EmojiDelete, emoji.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  if (sayacEkle(yapanId, 'emojiSil')) {
    await cezalandir(emoji.guild, yapanId, 'Toplu emoji silme', 'Anti-Emoji');
  }
});

// ─── Event: Sunucu güncelleme ────────────────────────────────────────────

client.on('guildUpdate', async (oldGuild, newGuild) => {
  if (!AYARLAR.korumalar.antiSunucu) return;

  const yapanId = await auditLogYapan(newGuild, AuditLogEvent.GuildUpdate, newGuild.id);
  if (!yapanId || guvenliMi(yapanId)) return;

  const degisiklikler = [];
  if (oldGuild.name !== newGuild.name) degisiklikler.push('isim');
  if (oldGuild.icon !== newGuild.icon) degisiklikler.push('ikon');
  if (oldGuild.vanityURLCode !== newGuild.vanityURLCode) degisiklikler.push('özel URL');

  if (degisiklikler.length > 0) {
    await cezalandir(newGuild, yapanId, `Sunucu ayarı değişikliği: ${degisiklikler.join(', ')}`, 'Anti-Sunucu');
    try {
      await newGuild.edit({
        name: oldGuild.name,
        icon: oldGuild.icon,
        reason: '[Guard] Yetkisiz değişiklik geri alındı',
      });
    } catch { /* */ }
  }
});

// ─── Event: Mesaj koruması ───────────────────────────────────────────────

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  if (guvenliMi(message.author.id)) return;

  // Önek komutlar
  if (message.content.startsWith(AYARLAR.onEk)) {
    await onEkKomut(message);
    return;
  }

  // @everyone / @here
  if (AYARLAR.korumalar.antiEtiket) {
    if (message.mentions.everyone) {
      if (sayacEkle(message.author.id, 'etiketSpam')) {
        await message.delete().catch(() => {});
        await cezalandir(message.guild, message.author.id, '@everyone/@here spam', 'Anti-Etiket');
        return;
      }
    }
  }

  // Yapay zeka filtresi (sadece link veya şüpheli kelime içeren mesajlar)
  if (AYARLAR.korumalar.antiAi && gemini && aiTaramaGerekliMi(message.content)) {
    const engellendi = await aiKorumaUygula(message);
    if (engellendi) return;
  }

  // Spam
  if (AYARLAR.korumalar.antiSpam) {
    const sebep = spamMi(message);
    if (sebep) {
      await message.delete().catch(() => {});
      await cezalandir(message.guild, message.author.id, sebep, 'Anti-Spam');
    }
  }
});

// ─── Önek komutlar (!yardim vb.) ─────────────────────────────────────────

async function onEkKomut(message) {
  const args = message.content.slice(AYARLAR.onEk.length).trim().split(/\s+/);
  const komut = args.shift()?.toLowerCase();

  if (komut === 'yardim' || komut === 'help') {
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🛡️ Guard Bot — Komutlar')
      .setDescription([
        '**Slash:** `/koruma` `/kilitle` `/kilitac` `/guvenli` `/guvenlicikar` `/guvenliliste` `/yardim`',
        `**Önek (${AYARLAR.onEk}):** \`${AYARLAR.onEk}yardim\` \`${AYARLAR.onEk}koruma\` \`${AYARLAR.onEk}kilitle\` \`${AYARLAR.onEk}kilitac\``,
        '',
        'Tüm ayarlar `bot.js` dosyasının üstündeki `AYARLAR` bölümünden düzenlenir.',
      ].join('\n'));
    return message.reply({ embeds: [embed] });
  }

  if (!sahipMi(message.author.id)) {
    return message.reply(AYARLAR.mesajlar.yetkisiz);
  }

  if (komut === 'kilitle') {
    await sunucuKilitle(message.guild, `Manuel kilit — ${message.author.tag}`);
    return message.reply('🔒 Sunucu kilitlendi.');
  }

  if (komut === 'kilitac' || komut === 'ac') {
    await sunucuKilitAc(message.guild);
    return message.reply(AYARLAR.mesajlar.kilitAcildi);
  }

  if (komut === 'koruma') {
    return message.reply({ embeds: [korumaEmbed()] });
  }
}

function korumaEmbed() {
  const aktif = Object.entries(AYARLAR.korumalar)
    .filter(([, v]) => v)
    .map(([k]) => `✅ ${k}`)
    .join('\n');

  return new EmbedBuilder()
    .setColor(0x00ff88)
    .setTitle('🛡️ Koruma Durumu')
    .addFields(
      { name: 'Aktif Korumalar', value: aktif || 'Yok', inline: false },
      { name: 'Ceza Türü', value: AYARLAR.ceza, inline: true },
      { name: 'Güvenli Liste', value: `${AYARLAR.guvenliListe.length} kullanıcı`, inline: true },
      { name: 'Kilitli Sunucular', value: `${kilitliSunucular.size}`, inline: true },
    )
    .setFooter({ text: 'Ayarlar: bot.js → AYARLAR' })
    .setTimestamp();
}

// ─── Slash komut işleyici ────────────────────────────────────────────────

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  if (commandName === 'yardim') {
    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle('🛡️ Guard Bot')
          .setDescription('Sunucunuzu raid, nuke ve spam\'e karşı korur.\n\nTüm ayarlar `bot.js` → `AYARLAR` bölümünden tek dosyada düzenlenir.')
          .addFields(
            { name: '/koruma', value: 'Koruma durumunu gösterir' },
            { name: '/kilitle & /kilitac', value: 'Sunucuyu kilitle / aç (sadece sahip)' },
            { name: '/guvenli & /guvenlicikar', value: 'Güvenli listeyi yönet (sadece sahip)' },
          ),
      ],
      ephemeral: true,
    });
  }

  if (commandName === 'koruma') {
    return interaction.reply({ embeds: [korumaEmbed()] });
  }

  if (commandName === 'kilitle' || commandName === 'kilitac') {
    if (!sahipMi(interaction.user.id)) {
      return interaction.reply({ content: AYARLAR.mesajlar.yetkisiz, ephemeral: true });
    }

    if (commandName === 'kilitle') {
      await sunucuKilitle(interaction.guild, `Manuel kilit — ${interaction.user.tag}`);
      return interaction.reply('🔒 Sunucu kilitlendi.');
    }

    await sunucuKilitAc(interaction.guild);
    return interaction.reply(AYARLAR.mesajlar.kilitAcildi);
  }

  if (commandName === 'guvenli' || commandName === 'guvenlicikar' || commandName === 'guvenliliste') {
    if (!sahipMi(interaction.user.id)) {
      return interaction.reply({ content: AYARLAR.mesajlar.yetkisiz, ephemeral: true });
    }

    if (commandName === 'guvenliliste') {
      const liste = AYARLAR.guvenliListe.length
        ? AYARLAR.guvenliListe.map((id) => `<@${id}>`).join('\n')
        : 'Liste boş';
      return interaction.reply({ content: `**Güvenli Liste:**\n${liste}`, ephemeral: true });
    }

    const hedef = interaction.options.getUser('kullanici');
    if (commandName === 'guvenli') {
      if (!AYARLAR.guvenliListe.includes(hedef.id)) {
        AYARLAR.guvenliListe.push(hedef.id);
      }
      return interaction.reply(
        AYARLAR.mesajlar.guvenliEklendi.replace('{kullanici}', hedef.tag)
      );
    }

    AYARLAR.guvenliListe = AYARLAR.guvenliListe.filter((id) => id !== hedef.id);
    return interaction.reply(
      AYARLAR.mesajlar.guvenliCikarildi.replace('{kullanici}', hedef.tag)
    );
  }
});

// ─── Bağlantı kontrolü ve başlat ─────────────────────────────────────────

const BEKLENMEYEN_DISCORD_IP_ON_EKLERI = ['195.175.', '213.74.'];

function baglantiHatasiYaz(err) {
  console.error('\n❌ Giriş başarısız:', err.message);
  console.error('\n📡 Discord sunucularına bağlanılamıyor. Bu genelde ağ/ISP engelidir, bot kodu hatası değildir.');
  console.error('\nDeneyebileceğiniz çözümler:');
  console.error('  1. VPN açın veya telefonunuzun mobil verisini hotspot olarak kullanın');
  console.error('  2. DNS\'i 1.1.1.1 veya 8.8.8.8 yapın (Sistem Ayarları → Ağ → DNS)');
  console.error('  3. Botu yurtdışı bir VPS/sunucuda çalıştırın (7/24 için de gerekli)');
  console.error('  4. Proxy kullanıyorsanız .env dosyasına HTTPS_PROXY=http://kullanici:sifre@host:port ekleyin');
  console.error('\nBağlantı testi: curl -I --connect-timeout 10 https://discord.com/api/v10/gateway\n');
}

async function discordErisimKontrol() {
  try {
    const adresler = await dns.resolve4('discord.com');
    const supheliIp = adresler.find((ip) =>
      BEKLENMEYEN_DISCORD_IP_ON_EKLERI.some((onEk) => ip.startsWith(onEk))
    );

    if (supheliIp) {
      console.warn(`⚠️  discord.com → ${adresler.join(', ')} (ISP engeli olabilir)`);
      console.warn('   VPN veya mobil veri ile tekrar deneyin.\n');
    }
  } catch {
    console.warn('⚠️  discord.com DNS çözümlenemedi. İnternet veya DNS ayarlarını kontrol edin.\n');
  }

  const controller = new AbortController();
  const zamanAsimi = setTimeout(() => controller.abort(), BAGLANTI_TIMEOUT);

  try {
    const yanit = await fetch('https://discord.com/api/v10/gateway', {
      signal: controller.signal,
      ...(clientOptions.rest.agent ? { dispatcher: clientOptions.rest.agent } : {}),
    });
    if (!yanit.ok) {
      console.warn(`⚠️  Discord API yanıt verdi ama beklenmeyen durum: HTTP ${yanit.status}`);
    }
  } catch (err) {
    const mesaj = err.name === 'AbortError' ? 'Bağlantı zaman aşımı' : err.message;
    console.error(`❌ Discord erişim testi başarısız: ${mesaj}`);
    baglantiHatasiYaz(err);
    process.exit(1);
  } finally {
    clearTimeout(zamanAsimi);
  }
}

function bekle(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function botuBaslat() {
  await discordErisimKontrol();

  for (let deneme = 1; deneme <= BAGLANTI_DENEME; deneme++) {
    try {
      if (deneme > 1) {
        console.log(`🔄 Yeniden deneme (${deneme}/${BAGLANTI_DENEME})...`);
      }
      await client.login(TOKEN);
      return;
    } catch (err) {
      const sonDeneme = deneme === BAGLANTI_DENEME;
      if (sonDeneme) {
        baglantiHatasiYaz(err);
        process.exit(1);
      }
      console.warn(`⚠️  Deneme ${deneme} başarısız: ${err.message}`);
      await bekle(5000 * deneme);
    }
  }
}

botuBaslat();