'use client';

import { useCallback, useEffect, useState } from 'react';
import { INITIAL_CMS, INITIAL_MENU } from '@/lib/seedData';
import { CmsConfigPayload, fetchCmsConfigRow, getSupabaseClient, upsertCmsConfigRow } from '@/lib/supabase';
import { CmsConfig, WeeklyMenu } from '@/types/faithfood';
import { useFaithFood } from '@/context/FaithFoodContext';

const CMS_LOCAL_KEY = 'faithFoodCmsV1';
const CMS_CHANNEL = 'ffi_cms_realtime_v1';

export function useCmsConfig() {
  const { state, dispatchAction } = useFaithFood();
  const [cms, setCms] = useState<CmsConfig>(state.cms || INITIAL_CMS);
  const [menu, setMenu] = useState<WeeklyMenu>(state.menu || INITIAL_MENU);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const persistMirror = useCallback((payload: CmsConfigPayload) => {
    try {
      localStorage.setItem(CMS_LOCAL_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, []);

  useEffect(() => {
    let active = true;

    // 1. Read localStorage mirror immediately
    Promise.resolve().then(() => {
      try {
        const cached = localStorage.getItem(CMS_LOCAL_KEY);
        if (cached && active) {
          const parsed = JSON.parse(cached) as Partial<CmsConfigPayload>;
          if (parsed.cms) setCms(parsed.cms);
          if (parsed.menu) setMenu(parsed.menu);
        }
      } catch {
        // ignore
      }
    });

    // 2. Fetch latest cms_config from Supabase (bypassing static cache)
    fetchCmsConfigRow()
      .then((remote) => {
        if (remote && active) {
          setCms(remote.cms);
          setMenu(remote.menu);
          persistMirror(remote);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    // 3. Cross-tab BroadcastChannel
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(CMS_CHANNEL);
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'CMS_UPDATED' && ev.data.payload) {
          const p = ev.data.payload as CmsConfigPayload;
          setCms(p.cms);
          setMenu(p.menu);
          persistMirror(p);
        }
      };
    }

    // 4. Supabase Realtime subscription on id=eq.cms_config (unique channel per mount)
    const supabase = getSupabaseClient();
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      try {
        channel = supabase
          .channel(`faith-food-cms-config-${Math.random().toString(36).slice(2)}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'faith_food_state', filter: 'id=eq.cms_config' },
            (payload) => {
              const next = (payload.new as { state?: CmsConfigPayload } | null)?.state;
              if (next?.cms && next?.menu) {
                setCms(next.cms);
                setMenu(next.menu);
                persistMirror(next);
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.error('[useCmsConfig] Realtime subscribe error:', err);
      }
    }

    return () => {
      active = false;
      bc?.close();
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [persistMirror]);

  const saveCmsConfig = useCallback(
    async (nextCms: CmsConfig, nextMenu: WeeklyMenu): Promise<{ ok: boolean; error?: string }> => {
      setIsSaving(true);
      const payload: CmsConfigPayload = {
        cms: nextCms,
        menu: nextMenu,
        updatedAt: new Date().toISOString(),
      };

      // Synchronous localStorage write first
      persistMirror(payload);
      setCms(nextCms);
      setMenu(nextMenu);

      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(CMS_CHANNEL);
        bc.postMessage({ type: 'CMS_UPDATED', payload });
        bc.close();
      }

      const supaRes = await upsertCmsConfigRow(payload);
      await dispatchAction({ type: 'UPDATE_CMS', cms: nextCms });
      await dispatchAction({ type: 'UPDATE_MENU', menu: nextMenu });
      setIsSaving(false);

      if (!supaRes.ok) {
        return { ok: false, error: supaRes.error };
      }
      return { ok: true };
    },
    [dispatchAction, persistMirror]
  );

  return { cms, menu, isLoading, isSaving, saveCmsConfig };
}
