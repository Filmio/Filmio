Pod::Spec.new do |s|
  s.name           = 'WatchtivoCast'
  s.version        = '1.0.0'
  s.summary        = 'Chromecast voor Watchtivo'
  s.description    = 'Zoekt tv\'s met Chromecast en speelt daar films, series en live tv op af.'
  s.author         = 'Watchtivo'
  s.homepage       = 'https://github.com/Watchtivo/Watchtivo'
  s.license        = { type: 'MIT' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # 4.8.6 is de laatste versie die Google via CocoaPods uitbrengt
  s.dependency 'google-cast-sdk', '~> 4.8.4'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
