import '@mantine/core/styles.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { MantineProvider,createTheme } from '@mantine/core'
import App from './App'
const theme=createTheme({primaryColor:'teal',defaultRadius:'sm',fontFamily:'Inter, Segoe UI, system-ui, sans-serif',headings:{fontWeight:'750'},colors:{dark:['#e8eef5','#bac7d3','#9bafbf','#718598','#4e6375','#354a5c','#25394a','#1a2938','#111d29','#0b141e']}})
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><App/></MantineProvider>)
