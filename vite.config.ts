import tailwindcss from '@tailwindcss/vite'
export default {server:{proxy:{'/__/firebase':'https://aleph-pds-diary.web.app'}},build:{target:'es2022'},plugins:[tailwindcss()]}
