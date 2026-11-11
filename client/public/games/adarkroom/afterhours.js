/* Shared theme bridge for the locally hosted game. No parent media credentials are used. */
(function(){
 function apply(theme){document.documentElement.dataset.theme=theme==='light'?'light':'dark';document.documentElement.style.colorScheme=theme==='light'?'light':'dark'}
 try{apply(localStorage.getItem('afterhours-theme'))}catch(e){apply('dark')}
 window.addEventListener('message',function(event){if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='afterhours-theme')return;apply(event.data.theme)})
})();
