mod araclar;
mod ayarlar;
mod hata;
mod indirici;
mod katalog;
mod kayit;
mod komutlar;
mod kurulum;
mod paylasim;
mod yol;

use tauri::{Emitter, Manager};
use tauri_plugin_deep_link::DeepLinkExt;

// Şablon arayüzü (Task 6'da değişecek) hâlâ çağırıyor.
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // İlk eklenti olmalı: ikinci örnek hiçbir şey başlatmadan kapanır, var olan pencere öne gelir.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
            // Windows'ta skilllb:// bağlantısı yeni bir örneğin argümanı olarak gelir: ana pencereye ilet.
            if let Some(b) = paylasim::argumanlardan(&args) {
                app.state::<paylasim::BekleyenBaglanti>().koy(b.clone());
                let _ = app.emit(paylasim::OLAY, b);
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(komutlar::Indiriciler::yeni())
        .manage(komutlar::SonKatalog::default())
        .manage(paylasim::BekleyenBaglanti::default())
        .setup(|app| {
            // Kurulu sürümde şema NSIS kurulumuyla kaydedilir; geliştirmede elle kaydedilir.
            #[cfg(debug_assertions)]
            if let Err(e) = app.deep_link().register("skilllb") {
                eprintln!("skilllb şeması kaydedilemedi: {e}");
            }
            // İlk açılış bir bağlantıyla olduysa arayüz `bekleyen_liste_baglantisi` ile alır.
            let ilk = paylasim::argumanlardan(std::env::args()).or_else(|| {
                let urller = app.deep_link().get_current().ok().flatten().unwrap_or_default();
                paylasim::argumanlardan(urller.iter().map(|u| u.as_str()))
            });
            if let Some(b) = ilk {
                app.state::<paylasim::BekleyenBaglanti>().koy(b);
            }
            komutlar::acilis_temizligi(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            komutlar::araclari_bul,
            komutlar::katalog_yukle,
            komutlar::ayarlari_al,
            komutlar::ayarlari_kaydet,
            komutlar::kayitlari_al,
            komutlar::skill_kur,
            komutlar::skill_kaldir,
            komutlar::skill_kapat,
            komutlar::skill_ac,
            komutlar::elle_eklenenler,
            komutlar::rehber_zip,
            komutlar::rehberli_onayla,
            komutlar::rehberli_kaldir,
            komutlar::klasor_uyarisi,
            komutlar::klasorde_goster,
            komutlar::yedek_klasorunu_ac,
            paylasim::bekleyen_liste_baglantisi,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
