import React, { useState, useEffect, useCallback } from 'react';
import { User, TimeRecord, Role, GeoLocation, BreakTime } from './types';
import { analyzeAttendance } from './services/geminiService';
import { supabase } from './services/supabaseClient';
import { 
  User as UserIcon, 
  MapPin, 
  LogOut, 
  Clock, 
  PlayCircle, 
  StopCircle, 
  Coffee, 
  Edit, 
  Save, 
  X,
  ShieldAlert,
  BarChart,
  Sparkles,
  Loader2
} from 'lucide-react';
import { format, differenceInMinutes, parseISO, startOfWeek, endOfWeek, isWithinInterval, startOfMonth, endOfMonth, isValid } from 'date-fns';
import { ja } from 'date-fns/locale';

// --- Components ---

// 1. Login Component
const Login: React.FC<{ onLogin: (u: User) => void; loading: boolean }> = ({ onLogin, loading }) => {
  const [id, setId] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsChecking(true);

    try {
      // Fetch user from Supabase matching ID and Password
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('login_id', id)
        .eq('password', pass)
        .single();

      if (error || !data) {
        setError('IDまたはパスワードが間違っています');
      } else {
        onLogin(data as User);
      }
    } catch (err) {
      setError('ログインエラーが発生しました');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <div className="bg-white p-8 rounded-lg shadow-lg w-full max-w-md border-t-4 border-brand-600">
        <h1 className="text-2xl font-bold text-gray-800 mb-6 flex items-center justify-center gap-2">
          <Clock className="w-8 h-8 text-brand-600" />
          りゅう産業勤怠管理
        </h1>
        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">ログインID</label>
            <input
              type="text"
              value={id}
              onChange={(e) => setId(e.target.value)}
              className="w-full px-4 py-2 border rounded-md focus:ring-2 focus:ring-brand-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">パスワード</label>
            <input
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              className="w-full px-4 py-2 border rounded-md focus:ring-2 focus:ring-brand-500 focus:outline-none"
              required
            />
          </div>
          {error && <p className="text-red-500 text-sm text-center">{error}</p>}
          <button
            type="submit"
            disabled={isChecking || loading}
            className="w-full bg-brand-600 text-white py-2 rounded-md hover:bg-brand-700 transition font-bold shadow-md flex justify-center items-center gap-2"
          >
            {isChecking ? <Loader2 className="animate-spin" size={20} /> : 'ログイン'}
          </button>
        </form>
        <div className="mt-6 text-center text-xs text-gray-400">
          <p>※アカウントをお持ちでない場合は、</p>
          <p>管理者（りゅうさん）に連絡して発行してもらってください。</p>
        </div>
      </div>
    </div>
  );
};

// 2. Employee Dashboard
const EmployeeDashboard: React.FC<{ 
  user: User; 
  records: TimeRecord[]; 
  onUpdateRecord: (r: TimeRecord) => void; 
  onLogout: () => void 
}> = ({ user, records, onUpdateRecord, onLogout }) => {
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const todayRecords = records.filter(r => r.userId === user.id && r.date === todayStr);
  const activeRecord = todayRecords.find(r => r.clockOut === null);

  const getCurrentPosition = (): Promise<GeoLocation> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            timestamp: pos.timestamp
          });
        },
        (err) => reject(err)
      );
    });
  };

  const handleClockIn = async () => {
    setLoading(true);
    try {
      const loc = await getCurrentPosition();
      const newRecord: TimeRecord = {
        id: crypto.randomUUID(),
        userId: user.id,
        date: todayStr,
        clockIn: new Date().toISOString(),
        clockOut: null,
        breaks: [],
        locationIn: loc
      };
      await onUpdateRecord(newRecord);
      setMsg('出勤しました (位置情報記録済)');
    } catch (e) {
      setMsg('位置情報の取得に失敗しました。');
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleClockOut = async () => {
    if (!activeRecord) return;
    setLoading(true);
    try {
      const loc = await getCurrentPosition();
      const updated: TimeRecord = {
        ...activeRecord,
        clockOut: new Date().toISOString(),
        locationOut: loc
      };
      const activeBreakIndex = updated.breaks.findIndex(b => b.end === null);
      if (activeBreakIndex >= 0) {
        updated.breaks[activeBreakIndex].end = new Date().toISOString();
      }
      await onUpdateRecord(updated);
      setMsg('退勤しました (位置情報記録済)');
    } catch (e) {
      setMsg('位置情報の取得に失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  const handleBreakStart = async () => {
    if (!activeRecord) return;
    const updated: TimeRecord = {
      ...activeRecord,
      breaks: [...activeRecord.breaks, { start: new Date().toISOString(), end: null }]
    };
    await onUpdateRecord(updated);
    setMsg('休憩に入りました');
  };

  const handleBreakEnd = async () => {
    if (!activeRecord) return;
    const updated = { ...activeRecord };
    // Create a new array to avoid mutating the state directly before sending
    updated.breaks = [...updated.breaks];
    const idx = updated.breaks.findIndex(b => b.end === null);
    if (idx !== -1) {
      updated.breaks[idx] = { ...updated.breaks[idx], end: new Date().toISOString() };
      await onUpdateRecord(updated);
      setMsg('休憩から戻りました');
    }
  };

  const isClockedIn = !!activeRecord;
  const isOnBreak = activeRecord?.breaks.some(b => b.end === null);
  
  let statusDisplay = '未出勤';
  if (isClockedIn) {
    statusDisplay = isOnBreak ? '休憩中' : '勤務中';
  } else if (todayRecords.length > 0) {
    statusDisplay = '退勤済み'; 
  }

  const myRecords = records.filter(r => r.userId === user.id);
  const currentMonthStart = startOfMonth(new Date());
  const currentMonthEnd = endOfMonth(new Date());
  
  const monthRecords = myRecords.filter(r => {
    const d = parseISO(r.date);
    return isWithinInterval(d, { start: currentMonthStart, end: currentMonthEnd });
  });

  const uniqueWorkDays = new Set(monthRecords.map(r => r.date)).size;

  const totalWorkMinutes = monthRecords.reduce((acc, r) => {
    if (!r.clockIn || !r.clockOut) return acc;
    const totalBreak = r.breaks.reduce((bAcc, b) => {
      if (b.start && b.end) return bAcc + differenceInMinutes(parseISO(b.end), parseISO(b.start));
      return bAcc;
    }, 0);
    const work = differenceInMinutes(parseISO(r.clockOut), parseISO(r.clockIn)) - totalBreak;
    return acc + Math.max(0, work);
  }, 0);

  return (
    <div className="min-h-screen bg-gray-100 pb-10">
      <header className="bg-brand-700 text-white p-4 shadow-md flex justify-between items-center sticky top-0 z-10">
        <div className="flex items-center gap-2">
           <UserIcon size={24} />
           <span className="font-bold text-lg">{user.name}</span>
        </div>
        <button onClick={onLogout} className="flex items-center gap-1 text-sm bg-brand-800 px-3 py-1 rounded hover:bg-brand-900">
          <LogOut size={16} /> ログアウト
        </button>
      </header>

      <div className="max-w-md mx-auto mt-6 p-4">
        <div className="bg-white rounded-xl shadow-lg p-6 mb-6 text-center">
           <h2 className="text-gray-500 uppercase text-sm font-bold tracking-wide mb-2">{todayStr}</h2>
           <div className="text-3xl font-bold text-gray-800 mb-4">
             {statusDisplay}
           </div>
           
           {msg && <div className="mb-4 text-green-600 bg-green-50 p-2 rounded text-sm animate-pulse">{msg}</div>}

           <div className="grid grid-cols-2 gap-4">
              {!isClockedIn && (
                <button 
                  onClick={handleClockIn} 
                  disabled={loading}
                  className="col-span-2 bg-blue-600 hover:bg-blue-700 text-white py-6 rounded-xl font-bold text-xl flex flex-col items-center justify-center gap-2 transition transform active:scale-95 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="animate-spin" /> : <PlayCircle size={32} />} 
                  {loading ? '処理中...' : (todayRecords.length > 0 ? '再出勤' : '出勤')}
                </button>
              )}

              {isClockedIn && !isOnBreak && (
                <>
                  <button 
                    onClick={handleBreakStart}
                    disabled={loading}
                    className="bg-yellow-500 hover:bg-yellow-600 text-white py-4 rounded-xl font-bold text-lg flex flex-col items-center justify-center gap-1 transition active:scale-95 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : <Coffee size={24} />} 休憩開始
                  </button>
                  <button 
                    onClick={handleClockOut}
                    disabled={loading}
                    className="bg-red-500 hover:bg-red-600 text-white py-4 rounded-xl font-bold text-lg flex flex-col items-center justify-center gap-1 transition active:scale-95 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : <StopCircle size={24} />} 退勤
                  </button>
                </>
              )}

              {isOnBreak && (
                 <button 
                 onClick={handleBreakEnd}
                 disabled={loading}
                 className="col-span-2 bg-green-500 hover:bg-green-600 text-white py-6 rounded-xl font-bold text-xl flex flex-col items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
               >
                 {loading ? <Loader2 className="animate-spin" /> : <PlayCircle size={32} />} 休憩戻り
               </button>
              )}
           </div>
           
           <div className="mt-4 text-xs text-gray-400">
             <MapPin size={12} className="inline mr-1" />
             打刻時に位置情報を記録します
           </div>

           {todayRecords.length > 0 && (
             <div className="mt-6 border-t pt-4">
               <h3 className="text-sm font-bold text-gray-500 mb-2">本日の履歴</h3>
               <ul className="text-sm text-gray-700 space-y-1">
                 {todayRecords.map((r, i) => (
                   <li key={r.id} className="flex justify-between px-4">
                     <span>{i+1}回目: {r.clockIn ? format(parseISO(r.clockIn), 'HH:mm') : '--:--'} 〜 {r.clockOut ? format(parseISO(r.clockOut), 'HH:mm') : '勤務中'}</span>
                   </li>
                 ))}
               </ul>
             </div>
           )}
        </div>

        <div className="bg-white rounded-xl shadow p-5">
           <h3 className="font-bold text-gray-700 mb-3 flex items-center gap-2">
             <BarChart size={20} /> 今月の実績
           </h3>
           <div className="grid grid-cols-2 gap-4 text-center">
             <div className="bg-indigo-50 p-3 rounded-lg">
               <div className="text-xs text-gray-500">出勤日数</div>
               <div className="text-xl font-bold text-indigo-700">{uniqueWorkDays}日</div>
             </div>
             <div className="bg-indigo-50 p-3 rounded-lg">
               <div className="text-xs text-gray-500">総労働時間</div>
               <div className="text-xl font-bold text-indigo-700">
                 {Math.floor(totalWorkMinutes / 60)}時間 {totalWorkMinutes % 60}分
               </div>
             </div>
           </div>
        </div>
      </div>
    </div>
  );
};

// 3. Admin Dashboard
const AdminDashboard: React.FC<{
  users: User[];
  records: TimeRecord[];
  onAddUser: (u: User) => Promise<void>;
  onUpdateRecord: (r: TimeRecord) => Promise<void>;
  onLogout: () => void;
}> = ({ users, records, onAddUser, onUpdateRecord, onLogout }) => {
  const [activeTab, setActiveTab] = useState<'employees' | 'attendance'>('employees');
  const [newUser, setNewUser] = useState({ name: '', loginId: '', password: '' });
  const [editRecord, setEditRecord] = useState<TimeRecord | null>(null);
  const [filterPeriod, setFilterPeriod] = useState<'week' | 'month'>('month');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [analyzingUser, setAnalyzingUser] = useState<string | null>(null);

  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.name || !newUser.loginId || !newUser.password) return;
    await onAddUser({
      id: crypto.randomUUID(),
      name: newUser.name,
      loginId: newUser.loginId,
      password: newUser.password,
      role: Role.EMPLOYEE
    });
    setNewUser({ name: '', loginId: '', password: '' });
    alert('従業員を登録しました');
  };

  const getFilteredRecords = () => {
    let start, end;
    if (filterPeriod === 'week') {
      start = startOfWeek(selectedDate, { weekStartsOn: 1 });
      end = endOfWeek(selectedDate, { weekStartsOn: 1 });
    } else {
      start = startOfMonth(selectedDate);
      end = endOfMonth(selectedDate);
    }
    
    return records.filter(r => {
      const d = parseISO(r.date);
      return isWithinInterval(d, { start, end });
    }).sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      if (dateA !== dateB) return dateA - dateB;
      const timeA = a.clockIn ? new Date(a.clockIn).getTime() : 0;
      const timeB = b.clockIn ? new Date(b.clockIn).getTime() : 0;
      return timeA - timeB;
    });
  };

  const filteredRecords = getFilteredRecords();

  const openMap = (loc?: GeoLocation) => {
    if (!loc) return;
    window.open(`https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`, '_blank');
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editRecord) {
      await onUpdateRecord(editRecord);
      setEditRecord(null);
    }
  };

  const runAnalysis = async (userId: string) => {
    setAnalyzingUser(userId);
    setAnalysisResult(null);
    const targetUser = users.find(u => u.id === userId);
    const userRecords = filteredRecords.filter(r => r.userId === userId);
    
    if (targetUser) {
      const result = await analyzeAttendance(targetUser, userRecords);
      setAnalysisResult(result);
    }
    setAnalyzingUser(null);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-gray-800 text-white p-4 flex justify-between items-center shadow-lg">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <ShieldAlert className="text-red-400" /> 管理画面
        </h1>
        <button onClick={onLogout} className="text-sm bg-gray-700 px-4 py-2 rounded hover:bg-gray-600">ログアウト</button>
      </header>

      <div className="p-6 max-w-7xl mx-auto">
        <div className="flex gap-4 mb-6 border-b border-gray-200">
          <button 
            onClick={() => setActiveTab('employees')}
            className={`pb-2 px-4 font-medium transition ${activeTab === 'employees' ? 'border-b-2 border-brand-600 text-brand-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            従業員管理
          </button>
          <button 
            onClick={() => setActiveTab('attendance')}
            className={`pb-2 px-4 font-medium transition ${activeTab === 'attendance' ? 'border-b-2 border-brand-600 text-brand-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            勤怠・集計
          </button>
        </div>

        {activeTab === 'employees' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white p-6 rounded-lg shadow">
              <h2 className="text-lg font-bold mb-4 text-gray-700">新規従業員登録</h2>
              <form onSubmit={handleRegisterUser} className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-600">氏名</label>
                  <input className="w-full border p-2 rounded" value={newUser.name} onChange={e => setNewUser({...newUser, name: e.target.value})} placeholder="山田 太郎" required />
                </div>
                <div>
                  <label className="block text-sm text-gray-600">ログインID</label>
                  <input className="w-full border p-2 rounded" value={newUser.loginId} onChange={e => setNewUser({...newUser, loginId: e.target.value})} placeholder="yamada" required />
                </div>
                <div>
                  <label className="block text-sm text-gray-600">パスワード</label>
                  <input className="w-full border p-2 rounded" type="password" value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} placeholder="********" required />
                </div>
                <button type="submit" className="w-full bg-brand-600 text-white py-2 rounded hover:bg-brand-700">登録</button>
              </form>
            </div>
            <div className="bg-white p-6 rounded-lg shadow">
              <h2 className="text-lg font-bold mb-4 text-gray-700">登録済み従業員一覧</h2>
              <ul className="divide-y">
                {users.filter(u => u.role === Role.EMPLOYEE).map(u => (
                  <li key={u.id} className="py-3 flex justify-between items-center">
                    <div>
                      <p className="font-bold">{u.name}</p>
                      <p className="text-xs text-gray-500">ID: {u.loginId}</p>
                    </div>
                  </li>
                ))}
                {users.filter(u => u.role === Role.EMPLOYEE).length === 0 && <p className="text-gray-400">登録されていません</p>}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'attendance' && (
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex flex-wrap items-center gap-4 mb-6">
              <div className="flex bg-gray-100 rounded p-1">
                <button 
                  onClick={() => setFilterPeriod('week')}
                  className={`px-3 py-1 rounded text-sm ${filterPeriod === 'week' ? 'bg-white shadow text-gray-800' : 'text-gray-500'}`}
                >週間</button>
                <button 
                  onClick={() => setFilterPeriod('month')}
                  className={`px-3 py-1 rounded text-sm ${filterPeriod === 'month' ? 'bg-white shadow text-gray-800' : 'text-gray-500'}`}
                >月間</button>
              </div>
              <input 
                type="date" 
                value={format(selectedDate, 'yyyy-MM-dd')}
                onChange={(e) => setSelectedDate(new Date(e.target.value))}
                className="border p-1 rounded text-sm"
              />
              <span className="text-sm text-gray-500">
                {filterPeriod === 'week' ? 'を含む週' : 'を含む月'}を表示
              </span>
            </div>

            {analysisResult && (
              <div className="mb-6 p-4 bg-indigo-50 border border-indigo-200 rounded-lg">
                 <h3 className="text-indigo-800 font-bold mb-2 flex items-center gap-2">
                   <Sparkles size={16} /> AI分析レポート
                 </h3>
                 <p className="text-sm text-gray-700 whitespace-pre-wrap">{analysisResult}</p>
                 <button onClick={() => setAnalysisResult(null)} className="mt-2 text-xs text-indigo-500 underline">閉じる</button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-100 text-gray-700 uppercase">
                  <tr>
                    <th className="px-4 py-3">氏名</th>
                    <th className="px-4 py-3">日付</th>
                    <th className="px-4 py-3">出勤</th>
                    <th className="px-4 py-3">退勤</th>
                    <th className="px-4 py-3">休憩</th>
                    <th className="px-4 py-3">実働</th>
                    <th className="px-4 py-3">場所</th>
                    <th className="px-4 py-3">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {users.filter(u => u.role === Role.EMPLOYEE).map(user => {
                    const userRecords = filteredRecords.filter(r => r.userId === user.id);
                    if (userRecords.length === 0) return null;

                    return (
                      <React.Fragment key={user.id}>
                        {userRecords.map(r => {
                           const start = r.clockIn ? parseISO(r.clockIn) : null;
                           const end = r.clockOut ? parseISO(r.clockOut) : null;
                           const totalBreak = r.breaks.reduce((acc, b) => {
                             if(b.start && b.end) return acc + differenceInMinutes(parseISO(b.end), parseISO(b.start));
                             return acc;
                           }, 0);
                           const workMinutes = (start && end) ? differenceInMinutes(end, start) - totalBreak : 0;
                           const hours = Math.floor(workMinutes / 60);
                           const mins = workMinutes % 60;

                           return (
                             <tr key={r.id} className="hover:bg-gray-50">
                               <td className="px-4 py-3 font-medium">{user.name}</td>
                               <td className="px-4 py-3">{r.date}</td>
                               <td className="px-4 py-3">{start ? format(start, 'HH:mm') : '-'}</td>
                               <td className="px-4 py-3">{end ? format(end, 'HH:mm') : '-'}</td>
                               <td className="px-4 py-3">{totalBreak}分</td>
                               <td className="px-4 py-3 font-bold text-gray-700">{workMinutes > 0 ? `${hours}h ${mins}m` : '-'}</td>
                               <td className="px-4 py-3 flex gap-2">
                                 {r.locationIn && (
                                   <button onClick={() => openMap(r.locationIn)} className="text-blue-500 hover:text-blue-700" title="出勤場所">
                                     <MapPin size={16} />
                                   </button>
                                 )}
                                 {r.locationOut && (
                                   <button onClick={() => openMap(r.locationOut)} className="text-red-500 hover:text-red-700" title="退勤場所">
                                     <MapPin size={16} />
                                   </button>
                                 )}
                               </td>
                               <td className="px-4 py-3">
                                 <button 
                                   onClick={() => setEditRecord(r)}
                                   className="text-gray-500 hover:text-gray-700"
                                 >
                                   <Edit size={16} />
                                 </button>
                               </td>
                             </tr>
                           );
                        })}
                        <tr className="bg-brand-50 border-t-2 border-brand-100">
                          <td colSpan={5} className="px-4 py-2 text-right font-bold text-brand-700">
                             期間合計 ({user.name}):
                          </td>
                          <td className="px-4 py-2 font-bold text-brand-700">
                             {(() => {
                                const daysWorked = new Set(userRecords.map(r => r.date)).size;
                                const totalMins = userRecords.reduce((acc, r) => {
                                  if(!r.clockIn || !r.clockOut) return acc;
                                  const br = r.breaks.reduce((b, brk) => (brk.start && brk.end) ? b + differenceInMinutes(parseISO(brk.end), parseISO(brk.start)) : b, 0);
                                  return acc + (differenceInMinutes(parseISO(r.clockOut), parseISO(r.clockIn)) - br);
                                }, 0);
                                return `${daysWorked}日 / ${Math.floor(totalMins / 60)}時間 ${totalMins % 60}分`;
                             })()}
                          </td>
                          <td colSpan={2} className="px-4 py-2">
                            <button 
                              onClick={() => runAnalysis(user.id)}
                              disabled={analyzingUser === user.id}
                              className="text-xs bg-white border border-brand-300 text-brand-600 px-2 py-1 rounded flex items-center gap-1 hover:bg-brand-50"
                            >
                               {analyzingUser === user.id ? '分析中...' : <><Sparkles size={12}/> AI分析</>}
                            </button>
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {editRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg w-full max-w-sm shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-lg">勤怠編集 ({editRecord.date})</h3>
              <button onClick={() => setEditRecord(null)}><X size={20} /></button>
            </div>
            <form onSubmit={saveEdit} className="space-y-4">
              <div>
                <label className="block text-sm text-gray-600 mb-1">出勤時間</label>
                <input 
                  type="datetime-local" 
                  className="w-full border p-2 rounded"
                  value={editRecord.clockIn ? format(parseISO(editRecord.clockIn), "yyyy-MM-dd'T'HH:mm") : ''}
                  onChange={(e) => {
                    const d = e.target.value ? new Date(e.target.value).toISOString() : null;
                    setEditRecord({...editRecord, clockIn: d});
                  }}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">退勤時間</label>
                <input 
                  type="datetime-local" 
                  className="w-full border p-2 rounded"
                  value={editRecord.clockOut ? format(parseISO(editRecord.clockOut), "yyyy-MM-dd'T'HH:mm") : ''}
                  onChange={(e) => {
                    const d = e.target.value ? new Date(e.target.value).toISOString() : null;
                    setEditRecord({...editRecord, clockOut: d});
                  }}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setEditRecord(null)} className="flex-1 py-2 bg-gray-200 rounded hover:bg-gray-300">キャンセル</button>
                <button type="submit" className="flex-1 py-2 bg-brand-600 text-white rounded hover:bg-brand-700 flex items-center justify-center gap-2">
                  <Save size={16} /> 保存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// --- Main App ---

const INITIAL_ADMIN_ID = 'ryuu1012';
const INITIAL_ADMIN_PASS = 'ryuu1012';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [records, setRecords] = useState<TimeRecord[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);

  // Initialize DB logic: Check if Admin exists, if not create one (only for demo purposes)
  useEffect(() => {
    const initApp = async () => {
      setIsLoadingData(true);
      
      // 1. Check/Fetch Users
      const { data: userData, error: userError } = await supabase.from('users').select('*');
      if (userError) {
        console.error('Error fetching users:', userError);
      } else {
        setUsers(userData as User[]);
        
        // If no users, create default admin
        if (!userData || userData.length === 0) {
          const defaultAdmin: User = {
             id: crypto.randomUUID(),
             name: '管理者',
             loginId: INITIAL_ADMIN_ID,
             password: INITIAL_ADMIN_PASS,
             role: Role.ADMIN
          };
          const { error } = await supabase.from('users').insert(defaultAdmin);
          if (!error) {
            setUsers([defaultAdmin]);
          }
        }
      }

      // 2. Fetch Records (For all users if admin, technically we could filter but simplistic here)
      const { data: recordData, error: recordError } = await supabase.from('records').select('*');
      if (recordError) {
        console.error('Error fetching records:', recordError);
      } else {
        setRecords(recordData as TimeRecord[]);
      }

      setIsLoadingData(false);
    };

    initApp();

    // Subscribe to realtime changes (Optional but cool)
    const subscription = supabase
      .channel('schema-db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, (payload) => {
        // Simple reload logic or state update
        if (payload.eventType === 'INSERT') {
          setRecords(prev => [...prev, payload.new as TimeRecord]);
        } else if (payload.eventType === 'UPDATE') {
          setRecords(prev => prev.map(r => r.id === (payload.new as TimeRecord).id ? payload.new as TimeRecord : r));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (payload) => {
         if (payload.eventType === 'INSERT') {
           setUsers(prev => [...prev, payload.new as User]);
         }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  const handleUpdateRecord = async (updated: TimeRecord) => {
    // Optimistic update
    setRecords(prev => {
      const exists = prev.find(r => r.id === updated.id);
      if (exists) {
        return prev.map(r => r.id === updated.id ? updated : r);
      }
      return [...prev, updated];
    });

    // Send to DB
    const { error } = await supabase.from('records').upsert(updated);
    if (error) {
      console.error('Error saving record:', error);
      alert('データの保存に失敗しました。');
    }
  };

  const handleAddUser = async (newUser: User) => {
    // Optimistic update
    setUsers(prev => [...prev, newUser]);
    
    // Send to DB
    const { error } = await supabase.from('users').insert(newUser);
    if (error) {
       console.error('Error adding user:', error);
       alert('ユーザーの追加に失敗しました。');
    }
  };

  if (!currentUser) {
    return <Login onLogin={setCurrentUser} loading={isLoadingData} />;
  }

  if (currentUser.role === Role.ADMIN) {
    return (
      <AdminDashboard 
        users={users} 
        records={records} 
        onAddUser={handleAddUser}
        onUpdateRecord={handleUpdateRecord}
        onLogout={() => setCurrentUser(null)} 
      />
    );
  }

  return (
    <EmployeeDashboard 
      user={currentUser} 
      records={records} 
      onUpdateRecord={handleUpdateRecord}
      onLogout={() => setCurrentUser(null)} 
    />
  );
}