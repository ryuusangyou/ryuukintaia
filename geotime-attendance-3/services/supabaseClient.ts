import { createClient } from '@supabase/supabase-js';

// ------------------------------------------------------------------
// 【設定手順】
// 1. Supabaseのプロジェクト画面を開く
// 2. 左下の歯車アイコン（Project Settings）をクリック
// 3. メニューから「API」を選択
// 4. 「Project URL」を下の SUPABASE_URL に貼り付け
// 5. 「Project API keys」にある「anon public」のキーを SUPABASE_ANON_KEY に貼り付け
// ------------------------------------------------------------------

const SUPABASE_URL = 'https://edzcvgatdqrhilmznwrk.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVkemN2Z2F0ZHFyaGlsbXpud3JrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ4MjUxMjAsImV4cCI6MjA4MDQwMTEyMH0.63OBxyClDjCdsDJSKB7NGmRuk816KHLq_RKC2ffCRpk';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
