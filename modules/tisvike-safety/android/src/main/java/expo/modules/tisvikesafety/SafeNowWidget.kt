package expo.modules.tisvikesafety

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/** Opens Safe Now via the normal authenticated device/app entry. Never dispatches an emergency itself. */
class SafeNowWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    launch.action = Intent.ACTION_VIEW
    launch.data = Uri.parse("tisvike://safe-now")
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val pending = PendingIntent.getActivity(context, 7213, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    for (id in ids) {
      val views = RemoteViews(context.packageName, R.layout.tisvike_safe_now_widget)
      views.setOnClickPendingIntent(R.id.tisvike_widget_button, pending)
      manager.updateAppWidget(id, views)
    }
  }
}
