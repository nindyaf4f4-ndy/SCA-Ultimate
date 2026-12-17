/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AccessStatus, AccessUser, AppLinkItem, GlobalAppConfig, PasscodeItem, AccessValidationResult } from '../types/access';
import { db } from './firebase';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';

const STORAGE_USERS_KEY = 'stifin_db_users_fs';
const STORAGE_PASSCODES_KEY = 'stifin_db_passcodes_fs';
const STORAGE_LINKS_KEY = 'stifin_db_links_fs';
const STORAGE_CONFIG_KEY = 'stifin_db_config_fs';

export function formatDateYMD(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

const DEFAULT_CONFIG: GlobalAppConfig = {
    appStatus: 'aktif',
    maintenanceMessage: 'Aplikasi STIFIn Ultimate sedang dalam pemeliharaan berkala atau nonaktif sementara oleh administrator. Silakan hubungi manajemen untuk informasi lebih lanjut.',
    adminPin: '3308',
    scriptUrl: ''
};

// Default initial database record for first-time setup if database is empty
function getDefaultMasterAdmin(): AccessUser {
    const today = new Date();
    const startDate = formatDateYMD(addDays(today, -5));
    const activeEnd = formatDateYMD(addDays(today, 365));
    return {
        id: 'usr-admin-1',
        nama: 'Master Administrator STIFIn',
        whatsapp: '081199887766',
        email: 'admin@stifin.com',
        stifinType: 'Te',
        bloodType: 'A',
        role: 'master_admin',
        passcode: 'admin123',
        token: 'master-admin-token',
        accessLink: '',
        tanggalAwal: startDate,
        tanggalBerakhir: activeEnd,
        status: 'aktif',
        catatan: 'Superuser database - Akses penuh kontrol aplikasi',
        createdAt: new Date().toISOString(),
        loginCount: 1
    };
}

function getDefaultMasterPasscode(): PasscodeItem {
    const today = new Date();
    return {
        id: 'pwd-1',
        code: 'admin123',
        label: 'Master Admin Database Key',
        status: 'aktif',
        tanggalAwal: formatDateYMD(addDays(today, -30)),
        tanggalBerakhir: formatDateYMD(addDays(today, 365)),
        usedCount: 1,
        createdAt: new Date().toISOString()
    };
}

export function generateRandomPassword(format: 'readable' | 'alphanumeric' | 'numeric' = 'readable', length = 8): string {
    if (format === 'numeric') {
        let code = '';
        for (let i = 0; i < length; i++) {
            code += Math.floor(Math.random() * 10).toString();
        }
        return code;
    }
    if (format === 'readable') {
        const words = ['STIFIN', 'ULTIMATE', 'PRO', 'ELITE', 'LEADER', 'GENIUS', 'TALENT', 'SMART'];
        const word = words[Math.floor(Math.random() * words.length)];
        const num = Math.floor(1000 + Math.random() * 9000);
        return `${word}-${num}`;
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let res = '';
    for (let i = 0; i < length; i++) {
        res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
}

export function generateRandomLinkToken(prefix = 'stifin'): string {
    const randomHex = Math.random().toString(36).substring(2, 8);
    const dateStamp = Date.now().toString(36).substring(4);
    return `${prefix}-${randomHex}${dateStamp}`.toLowerCase();
}

export function buildFullAppLink(token: string): string {
    if (typeof window === 'undefined') return `?token=${token}`;
    const base = window.location.origin + window.location.pathname;
    return `${base}?token=${encodeURIComponent(token)}`;
}

// In-memory state strictly synced with Firestore database
let memoryUsers: AccessUser[] = [];
let memoryPasscodes: PasscodeItem[] = [];
let memoryLinks: AppLinkItem[] = [];
let memoryConfig: GlobalAppConfig = DEFAULT_CONFIG;

let isInitialized = false;
export function initRealtimeSync() {
    if (isInitialized || typeof window === 'undefined') return;
    isInitialized = true;

    try {
        // Users from DB
        onSnapshot(collection(db, 'users'), snapshot => {
            const list: AccessUser[] = [];
            snapshot.forEach(d => list.push(d.data() as AccessUser));
            if (list.length === 0) {
                const admin = getDefaultMasterAdmin();
                setDoc(doc(db, 'users', admin.id), admin).catch(() => {});
                memoryUsers = [admin];
            } else {
                memoryUsers = list;
            }
            localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(memoryUsers));
        }, err => console.warn('Users DB sync error:', err));

        // Passcodes from DB
        onSnapshot(collection(db, 'passcodes'), snapshot => {
            const list: PasscodeItem[] = [];
            snapshot.forEach(d => list.push(d.data() as PasscodeItem));
            if (list.length === 0) {
                const pwd = getDefaultMasterPasscode();
                setDoc(doc(db, 'passcodes', pwd.id), pwd).catch(() => {});
                memoryPasscodes = [pwd];
            } else {
                memoryPasscodes = list;
            }
            localStorage.setItem(STORAGE_PASSCODES_KEY, JSON.stringify(memoryPasscodes));
        }, err => console.warn('Passcodes DB sync error:', err));

        // Links from DB
        onSnapshot(collection(db, 'links'), snapshot => {
            const list: AppLinkItem[] = [];
            snapshot.forEach(d => list.push(d.data() as AppLinkItem));
            memoryLinks = list;
            localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(memoryLinks));
        }, err => console.warn('Links DB sync error:', err));

        // Config from DB
        onSnapshot(doc(db, 'config', 'global'), snapshot => {
            if (snapshot.exists()) {
                memoryConfig = snapshot.data() as GlobalAppConfig;
            } else {
                setDoc(doc(db, 'config', 'global'), DEFAULT_CONFIG).catch(() => {});
                memoryConfig = DEFAULT_CONFIG;
            }
            localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(memoryConfig));
        }, err => console.warn('Config DB sync error:', err));
    } catch (e) {
        console.warn('Realtime DB sync init warning:', e);
    }
}

if (typeof window !== 'undefined') {
    initRealtimeSync();
}

export const AccessStorageService = {
    getGlobalConfig(): GlobalAppConfig {
        return memoryConfig;
    },

    updateGlobalConfig(partial: Partial<GlobalAppConfig>): GlobalAppConfig {
        memoryConfig = { ...memoryConfig, ...partial };
        localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(memoryConfig));
        setDoc(doc(db, 'config', 'global'), memoryConfig).catch(err => console.warn('Config update DB error:', err));
        return memoryConfig;
    },

    getUsers(): AccessUser[] {
        return memoryUsers.map(u => ({
            ...u,
            accessLink: u.accessLink || buildFullAppLink(u.token)
        }));
    },

    saveUser(user: Omit<AccessUser, 'id' | 'createdAt' | 'loginCount'> & { id?: string }): AccessUser {
        let savedUser: AccessUser;
        const now = new Date().toISOString();

        if (user.id) {
            const index = memoryUsers.findIndex(u => u.id === user.id);
            if (index !== -1) {
                savedUser = {
                    ...memoryUsers[index],
                    ...user,
                    accessLink: user.accessLink || buildFullAppLink(user.token || memoryUsers[index].token)
                };
                memoryUsers[index] = savedUser;
            } else {
                savedUser = {
                    ...user,
                    id: user.id,
                    accessLink: user.accessLink || buildFullAppLink(user.token),
                    createdAt: now,
                    loginCount: 0
                } as AccessUser;
                memoryUsers.unshift(savedUser);
            }
        } else {
            const token = user.token || generateRandomLinkToken(user.stifinType?.toLowerCase() || 'si');
            savedUser = {
                ...user,
                id: `usr-${Date.now().toString().slice(-6)}`,
                token,
                accessLink: buildFullAppLink(token),
                createdAt: now,
                loginCount: 0
            } as AccessUser;
            memoryUsers.unshift(savedUser);
        }

        localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(memoryUsers));
        setDoc(doc(db, 'users', savedUser.id), savedUser).catch(err => console.warn('Save user DB error:', err));

        this.syncUserToAppLink(savedUser);
        return savedUser;
    },

    deleteUser(id: string): boolean {
        const index = memoryUsers.findIndex(u => u.id === id);
        if (index === -1) return false;
        memoryUsers.splice(index, 1);
        localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(memoryUsers));
        deleteDoc(doc(db, 'users', id)).catch(err => console.warn('Delete user DB error:', err));
        return true;
    },

    toggleUserStatus(id: string): AccessUser | null {
        const target = memoryUsers.find(u => u.id === id);
        if (!target) return null;
        target.status = target.status === 'aktif' ? 'nonaktif' : 'aktif';
        localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(memoryUsers));
        setDoc(doc(db, 'users', target.id), target).catch(() => {});
        return target;
    },

    getClients(promotorId?: string): AccessUser[] {
        const clients = this.getUsers().filter(u => u.role === 'client');
        if (promotorId) {
            return clients.filter(c => c.createdByPromotorId === promotorId);
        }
        return clients;
    },

    getPromotors(): AccessUser[] {
        return this.getUsers().filter(u => u.role === 'promotor');
    },

    getPasscodes(): PasscodeItem[] {
        return memoryPasscodes;
    },

    savePasscode(item: Omit<PasscodeItem, 'id' | 'createdAt' | 'usedCount'> & { id?: string }): PasscodeItem {
        let saved: PasscodeItem;
        const now = new Date().toISOString();
        if (item.id) {
            const idx = memoryPasscodes.findIndex(p => p.id === item.id);
            if (idx !== -1) {
                saved = { ...memoryPasscodes[idx], ...item };
                memoryPasscodes[idx] = saved;
            } else {
                saved = { ...item, id: item.id, usedCount: 0, createdAt: now };
                memoryPasscodes.unshift(saved);
            }
        } else {
            saved = { ...item, id: `pwd-${Date.now().toString().slice(-6)}`, usedCount: 0, createdAt: now };
            memoryPasscodes.unshift(saved);
        }
        localStorage.setItem(STORAGE_PASSCODES_KEY, JSON.stringify(memoryPasscodes));
        setDoc(doc(db, 'passcodes', saved.id), saved).catch(() => {});
        return saved;
    },

    deletePasscode(id: string): boolean {
        if (memoryPasscodes.length <= 1) return false;
        const idx = memoryPasscodes.findIndex(p => p.id === id);
        if (idx === -1) return false;
        memoryPasscodes.splice(idx, 1);
        localStorage.setItem(STORAGE_PASSCODES_KEY, JSON.stringify(memoryPasscodes));
        deleteDoc(doc(db, 'passcodes', id)).catch(() => {});
        return true;
    },

    togglePasscodeStatus(id: string): PasscodeItem | null {
        const target = memoryPasscodes.find(p => p.id === id);
        if (!target) return null;
        target.status = target.status === 'aktif' ? 'nonaktif' : 'aktif';
        localStorage.setItem(STORAGE_PASSCODES_KEY, JSON.stringify(memoryPasscodes));
        setDoc(doc(db, 'passcodes', target.id), target).catch(() => {});
        return target;
    },

    getAppLinks(): AppLinkItem[] {
        return memoryLinks.map(l => ({
            ...l,
            fullUrl: l.fullUrl || buildFullAppLink(l.slugOrToken)
        }));
    },

    saveAppLink(link: Omit<AppLinkItem, 'id' | 'createdAt' | 'clicks'> & { id?: string }): AppLinkItem {
        let saved: AppLinkItem;
        const fullUrl = buildFullAppLink(link.slugOrToken);
        const now = new Date().toISOString();

        if (link.id) {
            const idx = memoryLinks.findIndex(l => l.id === link.id);
            if (idx !== -1) {
                saved = { ...memoryLinks[idx], ...link, fullUrl };
                memoryLinks[idx] = saved;
            } else {
                saved = { ...link, id: link.id, fullUrl, clicks: 0, createdAt: now };
                memoryLinks.unshift(saved);
            }
        } else {
            saved = { ...link, id: `lnk-${Date.now().toString().slice(-6)}`, fullUrl, clicks: 0, createdAt: now };
            memoryLinks.unshift(saved);
        }
        localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(memoryLinks));
        setDoc(doc(db, 'links', saved.id), saved).catch(() => {});
        return saved;
    },

    deleteAppLink(id: string): boolean {
        const idx = memoryLinks.findIndex(l => l.id === id);
        if (idx === -1) return false;
        memoryLinks.splice(idx, 1);
        localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(memoryLinks));
        deleteDoc(doc(db, 'links', id)).catch(() => {});
        return true;
    },

    toggleLinkStatus(id: string): AppLinkItem | null {
        const target = memoryLinks.find(l => l.id === id);
        if (!target) return null;
        target.status = target.status === 'aktif' ? 'nonaktif' : 'aktif';
        localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(memoryLinks));
        setDoc(doc(db, 'links', target.id), target).catch(() => {});
        return target;
    },

    syncUserToAppLink(user: AccessUser) {
        const existing = memoryLinks.find(l => l.slugOrToken === user.token);
        if (existing) {
            existing.title = `Link Akses: ${user.nama}`;
            existing.assignedUser = user.nama;
            existing.status = user.status;
            existing.tanggalAwal = user.tanggalAwal;
            existing.tanggalBerakhir = user.tanggalBerakhir;
            existing.fullUrl = buildFullAppLink(user.token);
            setDoc(doc(db, 'links', existing.id), existing).catch(() => {});
        } else {
            const newLink: AppLinkItem = {
                id: `lnk-${Date.now().toString().slice(-6)}`,
                title: `Link Akses: ${user.nama}`,
                slugOrToken: user.token,
                fullUrl: buildFullAppLink(user.token),
                assignedUser: user.nama,
                status: user.status,
                tanggalAwal: user.tanggalAwal,
                tanggalBerakhir: user.tanggalBerakhir,
                clicks: 0,
                createdAt: new Date().toISOString()
            };
            memoryLinks.unshift(newLink);
            setDoc(doc(db, 'links', newLink.id), newLink).catch(() => {});
        }
        localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(memoryLinks));
    },

    checkDateValidity(startDateStr: string, endDateStr: string): { status: 'active' | 'not_started' | 'expired'; remainingDays: number } {
        const todayStr = formatDateYMD(new Date());
        if (startDateStr && todayStr < startDateStr) {
            const startD = new Date(startDateStr).getTime();
            const nowD = new Date(todayStr).getTime();
            const diffDays = Math.ceil((startD - nowD) / (1000 * 60 * 60 * 24));
            return { status: 'not_started', remainingDays: diffDays };
        }
        if (endDateStr && todayStr > endDateStr) {
            const endD = new Date(endDateStr).getTime();
            const nowD = new Date(todayStr).getTime();
            const diffDays = Math.floor((nowD - endD) / (1000 * 60 * 60 * 24));
            return { status: 'expired', remainingDays: -diffDays };
        }
        if (endDateStr) {
            const endD = new Date(endDateStr).getTime();
            const nowD = new Date(todayStr).getTime();
            const remaining = Math.ceil((endD - nowD) / (1000 * 60 * 60 * 24));
            return { status: 'active', remainingDays: remaining };
        }
        return { status: 'active', remainingDays: 999 };
    },

    validateAccess(query: { passcode?: string; token?: string }): AccessValidationResult {
        const config = this.getGlobalConfig();
        if (config.appStatus === 'nonaktif') {
            return {
                isValid: false,
                reason: 'app_inactive',
                message: config.maintenanceMessage || 'Aplikasi STIFIn Ultimate sedang nonaktif oleh administrator.'
            };
        }

        const users = this.getUsers();

        if (query.token) {
            const trimmedToken = query.token.trim();
            const user = users.find(u => u.token.toLowerCase() === trimmedToken.toLowerCase());
            if (user) {
                if (user.status === 'nonaktif') {
                    return { isValid: false, reason: 'user_inactive', message: `Akses pengguna '${user.nama}' dinonaktifkan.`, user };
                }
                const dateCheck = this.checkDateValidity(user.tanggalAwal, user.tanggalBerakhir);
                if (dateCheck.status === 'not_started') {
                    return { isValid: false, reason: 'not_started', message: `Masa aktif belum dimulai (mulai ${user.tanggalAwal}).`, user, startDate: user.tanggalAwal, endDate: user.tanggalBerakhir };
                }
                if (dateCheck.status === 'expired') {
                    return { isValid: false, reason: 'expired', message: `Masa aktif telah berakhir pada ${user.tanggalBerakhir}.`, user, startDate: user.tanggalAwal, endDate: user.tanggalBerakhir };
                }

                user.loginCount = (user.loginCount || 0) + 1;
                user.lastAccessed = new Date().toISOString();
                setDoc(doc(db, 'users', user.id), user).catch(() => {});

                return { isValid: true, reason: 'valid', message: 'Akses link valid.', user, startDate: user.tanggalAwal, endDate: user.tanggalBerakhir, remainingDays: dateCheck.remainingDays };
            }
        }

        if (query.passcode) {
            const trimmedPass = query.passcode.trim();
            const user = users.find(u => u.passcode === trimmedPass);
            if (user) {
                if (user.status === 'nonaktif') {
                    return { isValid: false, reason: 'user_inactive', message: `Akses pengguna '${user.nama}' dinonaktifkan.`, user };
                }
                const dateCheck = this.checkDateValidity(user.tanggalAwal, user.tanggalBerakhir);
                if (dateCheck.status === 'not_started') {
                    return { isValid: false, reason: 'not_started', message: `Masa aktif belum dimulai (mulai ${user.tanggalAwal}).`, user, startDate: user.tanggalAwal, endDate: user.tanggalBerakhir };
                }
                if (dateCheck.status === 'expired') {
                    return { isValid: false, reason: 'expired', message: `Masa aktif telah berakhir pada ${user.tanggalBerakhir}.`, user, startDate: user.tanggalAwal, endDate: user.tanggalBerakhir };
                }

                user.loginCount = (user.loginCount || 0) + 1;
                user.lastAccessed = new Date().toISOString();
                setDoc(doc(db, 'users', user.id), user).catch(() => {});

                return { isValid: true, reason: 'valid', message: 'Autentikasi berhasil.', user, startDate: user.tanggalAwal, endDate: user.tanggalBerakhir, remainingDays: dateCheck.remainingDays };
            }
        }

        return { isValid: false, reason: 'not_found', message: 'Password akses atau token link tidak terdaftar dalam database.' };
    },

    exportDatabase(): string {
        return JSON.stringify({
            config: memoryConfig,
            users: memoryUsers,
            passcodes: memoryPasscodes,
            links: memoryLinks,
            exportedAt: new Date().toISOString()
        }, null, 2);
    },

    importDatabase(jsonStr: string): boolean {
        try {
            const data = JSON.parse(jsonStr);
            if (data.config) this.updateGlobalConfig(data.config);
            if (data.users && Array.isArray(data.users)) {
                memoryUsers = data.users;
                localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(memoryUsers));
                memoryUsers.forEach(u => setDoc(doc(db, 'users', u.id), u).catch(() => {}));
            }
            if (data.passcodes && Array.isArray(data.passcodes)) {
                memoryPasscodes = data.passcodes;
                localStorage.setItem(STORAGE_PASSCODES_KEY, JSON.stringify(memoryPasscodes));
                memoryPasscodes.forEach(p => setDoc(doc(db, 'passcodes', p.id), p).catch(() => {}));
            }
            if (data.links && Array.isArray(data.links)) {
                memoryLinks = data.links;
                localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(memoryLinks));
                memoryLinks.forEach(l => setDoc(doc(db, 'links', l.id), l).catch(() => {}));
            }
            return true;
        } catch (e) {
            console.error('Import database failed:', e);
            return false;
        }
    },

    resetToDefaults() {
        const admin = getDefaultMasterAdmin();
        const pwd = getDefaultMasterPasscode();

        memoryUsers = [admin];
        memoryPasscodes = [pwd];
        memoryLinks = [];
        memoryConfig = DEFAULT_CONFIG;

        localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(memoryUsers));
        localStorage.setItem(STORAGE_PASSCODES_KEY, JSON.stringify(memoryPasscodes));
        localStorage.setItem(STORAGE_LINKS_KEY, JSON.stringify(memoryLinks));
        localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(memoryConfig));

        setDoc(doc(db, 'users', admin.id), admin).catch(() => {});
        setDoc(doc(db, 'passcodes', pwd.id), pwd).catch(() => {});
        setDoc(doc(db, 'config', 'global'), memoryConfig).catch(() => {});
    }
};
