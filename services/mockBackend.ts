import { User, UserRole, WithdrawalRequest, SystemConfig, WithdrawalStatus, ApiResponse, AppNotification, SupportChat, ChatMessage } from '../types';

// Constants for LocalStorage
const DB_KEY = 'earnbit_db';
const SESSION_KEY = 'earnbit_session';

// Default Config
const INITIAL_CONFIG: SystemConfig = {
  minWithdrawalAmount: 100,
  globalAffiliateLink: 'https://earnbit.com/ref/global',
  globalAffiliateMessage: 'Join EarnBit today and start earning rewards immediately!'
};

// Database Interface
interface DB {
    users: User[];
    withdrawals: WithdrawalRequest[];
    notifications: AppNotification[];
    chats: SupportChat[];
    config: SystemConfig;
}

// Initial DB State
const INITIAL_DB: DB = {
    users: [],
    withdrawals: [],
    notifications: [],
    chats: [],
    config: INITIAL_CONFIG
};

class BackendService {
  private db: DB;

  constructor() {
      this.db = this.loadDB();
      // Ensure Admin Exists on Startup
      this.ensureAdmin();
  }

  // --- Helpers ---

  private loadDB(): DB {
      const stored = localStorage.getItem(DB_KEY);
      return stored ? { ...INITIAL_DB, ...JSON.parse(stored) } : INITIAL_DB;
  }

  private saveDB() {
      localStorage.setItem(DB_KEY, JSON.stringify(this.db));
  }

  private async delay(ms: number = 500) {
      return new Promise(resolve => setTimeout(resolve, ms));
  }

  private ensureAdmin() {
      const adminEmail = 'knockout15310@gmail.com';
      const adminPassword = 'admin';
      
      let admin = this.db.users.find(u => u.email === adminEmail);
      
      if (!admin) {
          const newAdmin: User = {
              id: 'admin-123',
              email: adminEmail,
              password: adminPassword, // Simple stored password for mock
              role: UserRole.ADMIN,
              balance: 0,
              totalEarned: 0,
              isBlocked: false,
              affiliateImages: [],
              coins: 0,
              sessionTaps: 0,
              cooldownUntil: null,
              createdAt: new Date().toISOString()
          };
          this.db.users.push(newAdmin);
          this.saveDB();
          console.log("Mock Admin Initialized: " + adminEmail);
      } else {
          // Force Admin Role if it exists but isn't admin (fixes legacy user data issues)
          if (admin.role !== UserRole.ADMIN) {
              admin.role = UserRole.ADMIN;
              this.saveDB();
              console.log("User promoted to Admin: " + adminEmail);
          }
      }
  }

  // --- Auth ---

  async login(email: string, password: string): Promise<ApiResponse<User>> {
    await this.delay();
    const user = this.db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    
    // Simple password check (In real app, hash this!)
    if (user && user.password === password) {
        if (user.isBlocked) {
            return { success: false, message: 'Account is blocked by Admin.' };
        }
        
        // Save Session
        localStorage.setItem(SESSION_KEY, user.id);
        return { success: true, data: user };
    }

    return { success: false, message: 'Invalid email or password.' };
  }

  async register(email: string, password: string): Promise<ApiResponse<User>> {
    await this.delay();
    
    if (this.db.users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
        return { success: false, message: 'Email already in use.' };
    }

    const newUser: User = {
        id: 'user-' + Date.now(),
        email: email,
        password: password,
        role: email === 'knockout15310@gmail.com' ? UserRole.ADMIN : UserRole.USER,
        balance: 0,
        totalEarned: 0,
        isBlocked: false,
        affiliateImages: [],
        coins: 0,
        sessionTaps: 0,
        cooldownUntil: null,
        createdAt: new Date().toISOString()
    };

    this.db.users.push(newUser);
    this.saveDB();
    
    localStorage.setItem(SESSION_KEY, newUser.id);
    return { success: true, data: newUser };
  }

  async logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  async refreshUser(userId: string): Promise<User | null> {
      // Reload DB to get fresh state
      this.db = this.loadDB();
      return this.db.users.find(u => u.id === userId) || null;
  }

  // For AuthContext
  onAuthChange(callback: (user: User | null) => void) {
      const userId = localStorage.getItem(SESSION_KEY);
      if (userId) {
          const user = this.db.users.find(u => u.id === userId);
          callback(user || null);
      } else {
          callback(null);
      }
  }

  // --- User Features ---

  async createWithdrawal(userId: string, amount: number, upiId: string): Promise<ApiResponse<null>> {
      await this.delay();
      this.db = this.loadDB(); // Sync

      const user = this.db.users.find(u => u.id === userId);
      if (!user) return { success: false, message: 'User not found' };

      const config = await this.getSystemConfig();

      if (amount < config.minWithdrawalAmount) return { success: false, message: `Minimum withdrawal is ₹${config.minWithdrawalAmount}` };
      if (user.balance < amount) return { success: false, message: 'Insufficient wallet balance' };

      // Deduct Balance
      user.balance = Number((user.balance - amount).toFixed(2));
      
      const newReq: WithdrawalRequest = {
          id: 'wd-' + Date.now(),
          userId,
          userEmail: user.email,
          amount,
          upiId,
          status: WithdrawalStatus.PENDING,
          date: new Date().toISOString()
      };

      this.db.withdrawals.push(newReq);
      this.saveDB();

      return { success: true, message: 'Withdrawal request submitted successfully.' };
  }

  async getUserWithdrawals(userId: string): Promise<WithdrawalRequest[]> {
      await this.delay(200);
      return this.db.withdrawals
        .filter(w => w.userId === userId)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  async uploadAffiliateImage(userId: string, imageBase64: string): Promise<ApiResponse<null>> {
      await this.delay();
      this.db = this.loadDB();
      const user = this.db.users.find(u => u.id === userId);
      if (user) {
          user.affiliateImages = [...(user.affiliateImages || []), imageBase64];
          this.saveDB();
          return { success: true };
      }
      return { success: false, message: 'User not found' };
  }

  // --- Game Logic ---

  async registerTap(userId: string): Promise<ApiResponse<User>> {
      // Small delay for realism, but fast enough for game
      await this.delay(50);
      this.db = this.loadDB();
      
      const user = this.db.users.find(u => u.id === userId);
      if (!user) return { success: false, message: 'User not found' };

      const now = Date.now();
      let message: string | undefined;

      // Check Cooldown
      if (user.cooldownUntil && now < user.cooldownUntil) {
          const remaining = Math.ceil((user.cooldownUntil - now) / 60000);
          return { success: false, message: `Cooldown active. Wait ${remaining}m` };
      }

      // Reset Session
      if (user.cooldownUntil && now >= user.cooldownUntil) {
          user.cooldownUntil = null;
          user.sessionTaps = 0;
      }

      // Check Limit
      if (user.sessionTaps >= 1000) {
          user.cooldownUntil = now + (5 * 60 * 1000); // 5 min
          user.sessionTaps = 0;
          this.saveDB();
          return { success: false, message: "Limit reached! 5 min cooldown started." };
      }

      // Update Stats
      user.sessionTaps++;
      user.coins++;

      // Auto Convert
      if (user.coins >= 1000) {
          user.coins -= 1000;
          user.balance += 1;
          user.totalEarned += 1;
          message = "1000 Coins converted to ₹1!";
      }

      this.saveDB();
      return { success: true, data: user, message };
  }

  // --- Notifications ---

  async sendNotification(title: string, message: string, targetEmail?: string): Promise<ApiResponse<null>> {
      await this.delay();
      this.db = this.loadDB();

      if (targetEmail) {
          const target = this.db.users.find(u => u.email.toLowerCase() === targetEmail.toLowerCase());
          if (!target) {
              return { success: false, message: 'User with this email not found.' };
          }
      }

      this.db.notifications.unshift({
          id: 'notif-' + Date.now(),
          title,
          message,
          date: new Date().toISOString(),
          isAdmin: true,
          targetEmail: targetEmail ? targetEmail.toLowerCase() : undefined
      });
      this.saveDB();
      return { success: true };
  }

  async getNotifications(userEmail: string): Promise<AppNotification[]> {
      // Filter: Show if it's a broadcast (no targetEmail) OR if it targets this specific user
      return this.db.notifications.filter(n => {
          if (!n.targetEmail) return true; // Broadcast
          return n.targetEmail.toLowerCase() === userEmail.toLowerCase();
      });
  }

  // --- Chat ---

  async sendMessage(userId: string, text: string, sender: 'user' | 'admin', userEmail?: string): Promise<ApiResponse<null>> {
      await this.delay(100);
      this.db = this.loadDB();
      
      let chat = this.db.chats.find(c => c.userId === userId);
      
      if (!chat) {
          chat = {
              userId,
              userEmail: userEmail || 'Unknown',
              messages: [],
              lastUpdated: Date.now(),
              lastSender: sender
          };
          this.db.chats.push(chat);
      }

      chat.messages.push({ sender, text, timestamp: Date.now() });
      chat.lastUpdated = Date.now();
      chat.lastSender = sender;
      if (userEmail) chat.userEmail = userEmail;

      this.saveDB();
      return { success: true };
  }

  async getSupportChat(userId: string): Promise<SupportChat | null> {
      return this.db.chats.find(c => c.userId === userId) || null;
  }

  async getAllSupportChats(): Promise<SupportChat[]> {
      return this.db.chats.sort((a, b) => b.lastUpdated - a.lastUpdated);
  }

  // --- Admin ---

  async getAllUsers(): Promise<User[]> {
      await this.delay();
      return this.db.users.filter(u => u.role === UserRole.USER);
  }

  async updateUserDetails(userId: string, updates: Partial<User>): Promise<ApiResponse<null>> {
      await this.delay();
      this.db = this.loadDB();
      const user = this.db.users.find(u => u.id === userId);
      if (user) {
          Object.assign(user, updates);
          this.saveDB();
          return { success: true };
      }
      return { success: false, message: 'User not found' };
  }

  async deleteUserImage(userId: string, imageIndex: number): Promise<ApiResponse<null>> {
      await this.delay();
      this.db = this.loadDB();
      const user = this.db.users.find(u => u.id === userId);
      if (user && user.affiliateImages) {
          user.affiliateImages.splice(imageIndex, 1);
          this.saveDB();
          return { success: true };
      }
      return { success: false, message: 'Image not found' };
  }

  async toggleBlockUser(userId: string): Promise<ApiResponse<boolean>> {
      await this.delay();
      this.db = this.loadDB();
      const user = this.db.users.find(u => u.id === userId);
      if (user) {
          user.isBlocked = !user.isBlocked;
          this.saveDB();
          return { success: true, data: user.isBlocked };
      }
      return { success: false, message: 'User not found' };
  }

  async getAllWithdrawals(): Promise<WithdrawalRequest[]> {
      await this.delay();
      return this.db.withdrawals.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  async processWithdrawal(reqId: string, approved: boolean): Promise<ApiResponse<null>> {
      await this.delay();
      this.db = this.loadDB();
      const req = this.db.withdrawals.find(w => w.id === reqId);
      
      if (!req) return { success: false, message: 'Request not found' };
      if (req.status !== WithdrawalStatus.PENDING) return { success: false, message: 'Already processed' };

      req.status = approved ? WithdrawalStatus.APPROVED : WithdrawalStatus.REJECTED;

      // Refund if rejected
      if (!approved) {
          const user = this.db.users.find(u => u.id === req.userId);
          if (user) {
              user.balance += req.amount;
          }
      }

      this.saveDB();
      return { success: true };
  }

  // --- Config & Stats ---

  async getSystemConfig(): Promise<SystemConfig> {
      return this.db.config;
  }

  async updateSystemConfig(config: SystemConfig): Promise<ApiResponse<null>> {
      await this.delay();
      this.db.config = config;
      this.saveDB();
      return { success: true };
  }

  async getDashboardStats() {
      await this.delay(100);
      const users = this.db.users.filter(u => u.role === UserRole.USER);
      const totalUserBalance = users.reduce((acc, curr) => acc + (curr.balance || 0), 0);
      const pendingWithdrawals = this.db.withdrawals.filter(w => w.status === WithdrawalStatus.PENDING).length;

      return {
          totalUsers: users.length,
          totalUserBalance,
          totalWithdrawals: this.db.withdrawals.length,
          pendingWithdrawals
      };
  }
}

export const mockBackend = new BackendService();