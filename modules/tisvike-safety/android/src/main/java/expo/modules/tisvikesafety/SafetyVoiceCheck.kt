package expo.modules.tisvikesafety

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/** SAFETY_VOICE_CHECK_V1. Main-thread, single-shot, on-device only. No recording saved. */
class SafetyVoiceCheck(private val context: Context, private val result: (List<String>, FloatArray?) -> Unit, private val failure: (String) -> Unit) {
  private var recognizer: SpeechRecognizer? = null
  private var closed = false
  fun start() {
    if (closed) return
    try {
      if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
        fail("On-device speech recognizer unavailable; use the I AM OK button")
        return
      }
      val r = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
      recognizer = r
      r.setRecognitionListener(object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onPartialResults(partialResults: Bundle?) {}
        override fun onEvent(eventType: Int, params: Bundle?) {}
        override fun onError(error: Int) { fail("Offline speech recognition error: $error; timer continues") }
        override fun onResults(results: Bundle?) {
          if (closed) return
          val texts = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.toList().orEmpty()
          val scores = results?.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)
          close()
          result(texts, scores)
        }
      })
      r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-ZA")
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
      })
    } catch (e: Exception) { fail("Offline speech failed: "+e.javaClass.simpleName+"; timer continues") }
  }
  private fun fail(message: String) { if (!closed) { close(); failure(message) } }
  fun close() {
    if (closed) return
    closed = true
    val r = recognizer; recognizer = null
    try { r?.cancel() } catch (_: Exception) {}
    try { r?.destroy() } catch (_: Exception) {}
  }
}
