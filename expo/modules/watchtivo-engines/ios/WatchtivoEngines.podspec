Pod::Spec.new do |s|
  s.name           = 'WatchtivoEngines'
  s.version        = '1.0.0'
  s.summary        = 'KSPlayer en AetherEngine voor Watchtivo'
  s.description    = 'Laat de Watchtivo-app afspelen met KSPlayer of AetherEngine.'
  s.author         = 'Watchtivo'
  s.homepage       = 'https://github.com/Watchtivo/Watchtivo'
  s.license        = { type: 'GPL-3.0' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
