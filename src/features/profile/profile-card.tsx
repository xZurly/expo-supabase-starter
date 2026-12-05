import { useEffect, useState } from 'react';

import { AppText, Button, Card, TextField } from '@/components';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

const MAX_NAME_LENGTH = 80;

/**
 * An online-only example that talks to Supabase directly, for contrast with
 * the offline-first tasks. Row Level Security lets each user read and update
 * only their own profile row, which a database trigger creates at sign-up.
 */
export function ProfileCard() {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [saved, setSaved] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'unavailable'>('loading');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !user) return;
    let active = true;
    supabase
      .from('profiles')
      .select('display_name')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setStatus('unavailable');
          return;
        }
        const value = data?.display_name ?? '';
        setName(value);
        setSaved(value);
        setStatus('ready');
      });
    return () => {
      active = false;
    };
  }, [user]);

  const save = async () => {
    if (!supabase || !user) return;
    setStatus('saving');
    setMessage(null);
    const displayName = name.trim().slice(0, MAX_NAME_LENGTH) || null;
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName })
      .eq('id', user.id);
    if (error) {
      setMessage(`Could not save: ${error.message}`);
    } else {
      setSaved(displayName ?? '');
      setName(displayName ?? '');
      setMessage('Saved.');
    }
    setStatus('ready');
  };

  return (
    <Card title="Profile">
      {status === 'unavailable' ? (
        <AppText tone="muted">Your profile is available when you&apos;re online.</AppText>
      ) : (
        <>
          <TextField
            label="Display name"
            placeholder="How should we call you?"
            value={name}
            onChangeText={setName}
            maxLength={MAX_NAME_LENGTH}
            editable={status === 'ready'}
            autoComplete="name"
            textContentType="name"
          />
          {message ? (
            <AppText variant="caption" tone={message === 'Saved.' ? 'success' : 'danger'}>
              {message}
            </AppText>
          ) : null}
          <Button
            title="Save"
            variant="secondary"
            onPress={save}
            loading={status === 'saving'}
            disabled={status !== 'ready' || name.trim() === saved}
          />
        </>
      )}
    </Card>
  );
}
