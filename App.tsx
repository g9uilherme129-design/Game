import React from 'react';
import Game from './components/Game';

const App: React.FC = () => {
  return (
    <div className="w-screen h-screen bg-black text-white">
      <Game />
    </div>
  );
};

export default App;