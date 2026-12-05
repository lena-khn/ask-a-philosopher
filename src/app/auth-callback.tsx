// Where Google sends people back to on the phone (askaphilosopher://auth-callback).
// The sign-in itself is finished in src/lib/google.ts; this screen only makes sure the app
// doesn't show "page not found" if the phone also opens this address.
import { Redirect } from 'expo-router';

export default function AuthCallback() {
  return <Redirect href="/" />;
}
