import { Outlet } from 'react-router-dom';
import { isAppRuntime } from '../lib/runtime';
import { OpenInApp } from '../pages/OpenInApp';

export function AppGate() {
  return isAppRuntime ? <Outlet /> : <OpenInApp />;
}
