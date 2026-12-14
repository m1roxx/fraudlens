import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { useLoginMutation } from '@/entities/session';
import { getErrorMessage } from '@/shared/api';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

const schema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

type LoginValues = z.infer<typeof schema>;

interface LoginFormProps {
  /** Values the form starts with, for example the demo account. */
  defaultValues?: Partial<LoginValues>;
  onSuccess?: () => void;
}

export function LoginForm({ defaultValues, onSuccess }: LoginFormProps) {
  const { t } = useTranslation();
  const [login, { isLoading, error }] = useLoginMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(schema), defaultValues });

  const onSubmit = handleSubmit(async (values) => {
    const result = await login(values);
    if (!result.error) onSuccess?.();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{getErrorMessage(error, t('common.networkError'))}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-2">
        <Label htmlFor="email">{t('auth.email')}</Label>
        <Input id="email" type="email" autoComplete="username" aria-invalid={!!errors.email} {...register('email')} />
        {errors.email && <p className="text-sm text-destructive">{t('auth.emailInvalid')}</p>}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t('auth.password')}</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          {...register('password')}
        />
        {errors.password && <p className="text-sm text-destructive">{t('auth.passwordRequired')}</p>}
      </div>
      <Button type="submit" disabled={isLoading}>
        {isLoading ? t('auth.signingIn') : t('auth.signIn')}
      </Button>
    </form>
  );
}
