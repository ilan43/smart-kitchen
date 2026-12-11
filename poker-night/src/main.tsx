import { render } from 'preact';
import { App } from './app';
import { initPwa } from './pwa';
import './styles.css';

initPwa();
render(<App />, document.getElementById('app')!);
